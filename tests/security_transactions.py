"""Regression tests against disposable local PostgreSQL; never connects to the app database."""
import concurrent.futures
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
def local_user():
    os.setgid(1000)
    os.setuid(1000)

class TransactionSafety(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(prefix="security-db-", dir="/tmp")
        cls.home = Path(cls.tmp.name)
        subprocess.run(["chown", "lovable:lovable", str(cls.home)], check=True)
        cls.data = cls.home / "data"
        subprocess.run(["initdb", "-D", str(cls.data), "-A", "trust", "--no-locale"], preexec_fn=local_user, check=True, stdout=subprocess.DEVNULL)
        subprocess.run(["pg_ctl", "-D", str(cls.data), "-l", str(cls.home / "server.log"), "-o", f"-k {cls.home} -p 55439 -h ''", "-w", "start"], preexec_fn=local_user, check=True, stdout=subprocess.DEVNULL)
        cls.sql("""
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE TABLE orders(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,order_id text UNIQUE,customer_id text,status text,amount numeric,currency text,payment_method text,delivered_at timestamptz,delivery_file_path text,account_type text,country text,quantity integer);
        CREATE TABLE customer_wallets(telegram_id text PRIMARY KEY,balance_inr numeric DEFAULT 0,balance_usdt numeric DEFAULT 0,total_earned numeric DEFAULT 0,total_earned_usdt numeric DEFAULT 0,total_withdrawn numeric DEFAULT 0,total_withdrawn_usdt numeric DEFAULT 0,updated_at timestamptz);
        CREATE TABLE wallet_transactions(id uuid DEFAULT gen_random_uuid(),telegram_id text,currency text,amount numeric,type text,reference_id text,note text,CONSTRAINT wallet_transactions_type_check CHECK(type IN ('topup','admin_credit','admin_debit','order_payment','refund')));
        CREATE TABLE account_inventory(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,status text,order_id text,allocated_at timestamptz,created_at timestamptz DEFAULT now(),country text,account_type text,file_path text,file_name text);
        CREATE TABLE sell_sessions(id uuid DEFAULT gen_random_uuid(),chat_id text PRIMARY KEY,state text,phone_number text,country_code text,service text,withdrawal_method text,phone_code_hash text,mtproto_session text,updated_at timestamptz);
        CREATE TABLE sell_pricing(country_code text,service text,is_active boolean,price_inr numeric,price_usdt numeric);
        CREATE TABLE account_submissions(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,seller_telegram_id text,seller_username text,country_code text,service text,phone_number text,session_string text,price_inr numeric,price_usdt numeric,status text,credited_at timestamptz,notes text);
        CREATE TABLE withdrawal_requests(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,telegram_id text,amount_inr numeric,method text,payout_address text,status text,resolved_at timestamptz);
        CREATE TABLE sell_settings(id integer,min_withdrawal_inr numeric); INSERT INTO sell_settings VALUES(1,50);
        """)
        source = (ROOT / "supabase/migrations/20260513072637_99db6bf1-bbec-4629-bd4e-6440bd48a10e.sql").read_text()
        cls.sql(source[source.index("CREATE OR REPLACE FUNCTION public.adjust_wallet_balance"):source.index("-- Add unique constraint")])
        for name in ["0003_atomic_wallet_stock_and_seller_operations.sql", "0004_guard_delivery_release_and_seller_reversals.sql", "0005_support_seller_ledger_types_and_safe_release.sql"]:
            cls.sql((ROOT / "drizzle/migrations" / name).read_text())

    @classmethod
    def tearDownClass(cls):
        subprocess.run(["pg_ctl", "-D", str(cls.data), "-m", "immediate", "stop"], preexec_fn=local_user, stdout=subprocess.DEVNULL, check=True)
        cls.tmp.cleanup()

    @classmethod
    def sql(cls, query, allow_error=False):
        env = {k:v for k,v in os.environ.items() if not k.startswith("PG")}
        result = subprocess.run(["psql", "-h", str(cls.home), "-p", "55439", "-U", "lovable", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-c", query], env=env, capture_output=True, text=True)
        if not allow_error and result.returncode: raise AssertionError(result.stderr)
        return result

    def setUp(self):
        self.sql("TRUNCATE orders,customer_wallets,wallet_transactions,account_inventory,sell_sessions,sell_pricing,account_submissions,withdrawal_requests")

    def parallel(self, query):
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(lambda _: self.sql(query, True), range(2)))

    def test_one_order_is_charged_once(self):
        self.sql("INSERT INTO customer_wallets(telegram_id,balance_inr) VALUES('buyer',500); INSERT INTO orders(order_id,customer_id,status,amount,currency) VALUES('ORDTEST','buyer','pending',50,'INR')")
        results=self.parallel("SELECT pay_order_from_wallet('ORDTEST','buyer')")
        self.assertEqual(sum(r.returncode == 0 for r in results),1)
        self.assertEqual(self.sql("SELECT balance_inr FROM customer_wallets").stdout.strip(),"450")
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions").stdout.strip(),"1")

    def test_insufficient_funds_roll_back_order_and_ledger(self):
        self.sql("INSERT INTO customer_wallets(telegram_id,balance_inr) VALUES('buyer',10); INSERT INTO orders(order_id,customer_id,status,amount,currency) VALUES('ORDTEST','buyer','pending',50,'INR')")
        self.assertNotEqual(self.sql("SELECT pay_order_from_wallet('ORDTEST','buyer')",True).returncode,0)
        self.assertEqual(self.sql("SELECT status FROM orders").stdout.strip(),"pending")
        self.assertEqual(self.sql("SELECT balance_inr FROM customer_wallets").stdout.strip(),"10")
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions").stdout.strip(),"0")

    def test_two_buyers_cannot_reserve_the_same_account(self):
        self.sql("INSERT INTO orders(order_id,status,quantity,country,account_type) VALUES('ORDA','approved',1,'IN','Regular'),('ORDB','approved',1,'IN','Regular'); INSERT INTO account_inventory(status,country,account_type) VALUES('available','IN','regular')")
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda order:self.sql(f"SELECT reserve_order_inventory('{order}',gen_random_uuid())->>'success'").stdout.strip(),['ORDA','ORDB']))
        self.assertEqual(sorted(results),['false','true'])
        self.assertEqual(self.sql("SELECT count(*) FROM orders WHERE delivery_claim IS NOT NULL").stdout.strip(),"1")

    def test_same_order_cannot_be_delivered_twice(self):
        self.sql("INSERT INTO orders(order_id,status,quantity,country,account_type) VALUES('ORDA','approved',1,'IN','Regular'); INSERT INTO account_inventory(status,country,account_type) VALUES('available','IN','regular'),('available','IN','regular')")
        results=self.parallel("SELECT reserve_order_inventory('ORDA',gen_random_uuid())->>'success'")
        self.assertEqual(sorted(r.stdout.strip() for r in results),['false','true'])
        self.assertEqual(self.sql("SELECT count(*) FROM account_inventory WHERE status='available'").stdout.strip(),"1")

    def test_insufficient_stock_reserves_nothing(self):
        self.sql("INSERT INTO orders(order_id,status,quantity,country,account_type) VALUES('ORDA','approved',2,'IN','Regular'); INSERT INTO account_inventory(status,country,account_type) VALUES('available','IN','regular')")
        self.assertEqual(self.sql("SELECT reserve_order_inventory('ORDA',gen_random_uuid())->>'error'").stdout.strip(),"insufficient_stock")
        self.assertEqual(self.sql("SELECT count(*) FROM account_inventory WHERE status='available'").stdout.strip(),"1")
        self.assertEqual(self.sql("SELECT count(*) FROM orders WHERE delivery_claim IS NOT NULL").stdout.strip(),"0")

    def test_wrong_claim_and_ambiguous_send_cannot_release_stock(self):
        self.sql("INSERT INTO orders(order_id,status,quantity,country,account_type) VALUES('ORDA','approved',1,'IN','Regular'); INSERT INTO account_inventory(status,country,account_type) VALUES('available','IN','regular')")
        claim="00000000-0000-4000-8000-000000000001"
        self.sql(f"SELECT reserve_order_inventory('ORDA','{claim}')")
        self.assertEqual(self.sql("SELECT release_prepared_inventory('ORDA',gen_random_uuid())").stdout.strip(),"f")
        self.sql("UPDATE orders SET delivery_state='sending'")
        self.assertEqual(self.sql(f"SELECT release_prepared_inventory('ORDA','{claim}')").stdout.strip(),"f")
        self.assertEqual(self.sql("SELECT count(*) FROM account_inventory WHERE status='allocated'").stdout.strip(),"1")

    def test_public_roles_cannot_process_wallet_or_stock(self):
        self.assertNotEqual(self.sql("SET ROLE anon; SELECT pay_order_from_wallet('ORDA','buyer')",True).returncode,0)
        self.assertNotEqual(self.sql("SET ROLE authenticated; SELECT reserve_order_inventory('ORDA',gen_random_uuid())",True).returncode,0)

    def test_seller_credit_is_once_and_ledger_backed(self):
        self.sql("INSERT INTO sell_sessions(chat_id,state,phone_number,country_code,service) VALUES('seller','awaiting_code','+12345678','IN','telegram'); INSERT INTO sell_pricing VALUES('IN','telegram',true,50,1)")
        results=self.parallel("SELECT credit_seller_submission('seller','user','+12345678','IN','telegram','enc:v1:test')")
        self.assertEqual(sum(r.returncode==0 for r in results),1)
        self.assertEqual(self.sql("SELECT balance_inr FROM customer_wallets").stdout.strip(),"50")
        self.assertEqual(self.sql("SELECT type FROM wallet_transactions").stdout.strip(),"seller_credit")

    def test_withdrawal_hold_and_refund_only_once(self):
        self.sql("INSERT INTO customer_wallets(telegram_id,balance_inr) VALUES('seller',100); INSERT INTO sell_sessions(chat_id,state,phone_number,withdrawal_method) VALUES('seller','awaiting_payout_address','50','upi')")
        results=self.parallel("SELECT request_seller_withdrawal('seller',50,'upi','test@upi')")
        self.assertEqual(sum(r.returncode==0 for r in results),1)
        self.assertEqual(self.sql("SELECT balance_inr FROM customer_wallets").stdout.strip(),"50")
        request_id=self.sql("SELECT id FROM withdrawal_requests").stdout.strip()
        results=self.parallel(f"SELECT resolve_seller_withdrawal('{request_id}',false)")
        self.assertEqual(sum(r.returncode==0 for r in results),1)
        self.assertEqual(self.sql("SELECT balance_inr FROM customer_wallets").stdout.strip(),"100")
        self.assertEqual(self.sql("SELECT count(*) FROM wallet_transactions").stdout.strip(),"2")

if __name__ == '__main__': unittest.main()