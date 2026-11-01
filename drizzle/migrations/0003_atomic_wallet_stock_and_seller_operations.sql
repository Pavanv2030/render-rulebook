ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_claim uuid, ADD COLUMN IF NOT EXISTS delivery_state text;
ALTER TABLE public.withdrawal_requests ADD COLUMN IF NOT EXISTS ledger_hold boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.pay_order_from_wallet(_order_id text, _customer_id text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders; result jsonb;
BEGIN
 SELECT * INTO o FROM public.orders WHERE order_id=_order_id AND customer_id=_customer_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
 IF o.status <> 'pending' OR o.delivered_at IS NOT NULL OR o.delivery_file_path IS NOT NULL THEN RAISE EXCEPTION 'Order is no longer pending'; END IF;
 IF o.amount <= 0 OR upper(o.currency) NOT IN ('INR','USDT') THEN RAISE EXCEPTION 'Invalid order amount or currency'; END IF;
 IF EXISTS(SELECT 1 FROM public.wallet_transactions WHERE reference_id=_order_id AND type='order_payment') THEN RAISE EXCEPTION 'Payment already recorded'; END IF;
 result := public.adjust_wallet_balance(_customer_id,upper(o.currency),-o.amount,'order_payment',_order_id,'Order '||_order_id);
 UPDATE public.orders SET status='approved',payment_method='Wallet' WHERE id=o.id;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.pay_order_from_wallet(text,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.pay_order_from_wallet(text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.reserve_order_inventory(_order_id text,_claim uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders; ids uuid[]; accounts jsonb; typ text;
BEGIN
 SELECT * INTO o FROM public.orders WHERE order_id=_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
 IF o.status NOT IN ('approved','payment_received') OR o.delivered_at IS NOT NULL OR o.delivery_file_path IS NOT NULL OR o.delivery_claim IS NOT NULL THEN RETURN jsonb_build_object('success',false,'error','delivery_already_claimed_or_ineligible'); END IF;
 IF o.quantity <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
 typ := CASE WHEN lower(o.account_type) LIKE '%aged%' THEN 'aged' ELSE 'regular' END;
 SELECT array_agg(id) INTO ids FROM (SELECT id FROM public.account_inventory WHERE status='available' AND country=coalesce(o.country,'IN') AND account_type=typ ORDER BY created_at,id LIMIT o.quantity FOR UPDATE SKIP LOCKED) locked;
 IF coalesce(array_length(ids,1),0) < o.quantity THEN RETURN jsonb_build_object('success',false,'error','insufficient_stock','available',coalesce(array_length(ids,1),0),'requested',o.quantity); END IF;
 UPDATE public.account_inventory SET status='allocated',order_id=_order_id,allocated_at=now() WHERE id=ANY(ids) AND status='available';
 UPDATE public.orders SET delivery_claim=_claim,delivery_state='preparing' WHERE id=o.id;
 SELECT jsonb_agg(to_jsonb(i)) INTO accounts FROM public.account_inventory i WHERE id=ANY(ids);
 RETURN jsonb_build_object('success',true,'order',to_jsonb(o),'accounts',accounts);
END; $$;
REVOKE ALL ON FUNCTION public.reserve_order_inventory(text,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.reserve_order_inventory(text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.finalize_order_delivery(_order_id text,_claim uuid,_path text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.orders SET status='delivered',delivery_file_path=_path,delivered_at=now(),delivery_state='delivered' WHERE order_id=_order_id AND delivery_claim=_claim AND delivery_state IN ('preparing','sending');
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.finalize_order_delivery(text,uuid,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.finalize_order_delivery(text,uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.credit_seller_submission(_chat_id text,_username text,_phone text,_country text,_service text,_encrypted_session text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.sell_sessions; price public.sell_pricing; sub_id uuid; result jsonb;
BEGIN
 SELECT * INTO st FROM public.sell_sessions WHERE chat_id=_chat_id FOR UPDATE;
 IF NOT FOUND OR st.state NOT IN ('awaiting_code','awaiting_2fa') OR st.phone_number IS DISTINCT FROM _phone OR st.country_code IS DISTINCT FROM _country OR st.service IS DISTINCT FROM _service THEN RAISE EXCEPTION 'Seller session already processed or changed'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('seller-phone:'||_phone,0));
 IF EXISTS(SELECT 1 FROM public.account_submissions WHERE phone_number=_phone AND status IN ('pending','approved')) THEN RAISE EXCEPTION 'Phone already submitted'; END IF;
 IF _encrypted_session NOT LIKE 'enc:v1:%' THEN RAISE EXCEPTION 'Encrypted session required'; END IF;
 SELECT * INTO price FROM public.sell_pricing WHERE country_code=_country AND service=_service AND is_active=true;
 IF NOT FOUND OR price.price_inr < 0 THEN RAISE EXCEPTION 'Sell price unavailable'; END IF;
 INSERT INTO public.account_submissions(seller_telegram_id,seller_username,country_code,service,phone_number,session_string,price_inr,price_usdt,status,credited_at) VALUES(_chat_id,_username,_country,_service,_phone,_encrypted_session,price.price_inr,price.price_usdt,'approved',now()) RETURNING id INTO sub_id;
 result := public.adjust_wallet_balance(_chat_id,'INR',price.price_inr,'seller_credit',sub_id::text,'Account sale');
 UPDATE public.sell_sessions SET state='idle',phone_number=NULL,phone_code_hash=NULL,mtproto_session=NULL,country_code=NULL,service=NULL,updated_at=now() WHERE chat_id=_chat_id;
 RETURN result || jsonb_build_object('submission_id',sub_id,'price_inr',price.price_inr);
END; $$;
REVOKE ALL ON FUNCTION public.credit_seller_submission(text,text,text,text,text,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.credit_seller_submission(text,text,text,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.request_seller_withdrawal(_chat_id text,_amount numeric,_method text,_address text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.sell_sessions; request_id uuid; minimum numeric;
BEGIN
 SELECT * INTO st FROM public.sell_sessions WHERE chat_id=_chat_id FOR UPDATE;
 IF NOT FOUND OR st.state <> 'awaiting_payout_address' OR st.withdrawal_method IS DISTINCT FROM _method OR st.phone_number::numeric IS DISTINCT FROM _amount THEN RAISE EXCEPTION 'Withdrawal session already processed or changed'; END IF;
 SELECT min_withdrawal_inr INTO minimum FROM public.sell_settings WHERE id=1;
 IF _amount <= 0 OR _amount < coalesce(minimum,500) OR length(_address) NOT BETWEEN 4 AND 200 OR _method NOT IN ('upi','btc','eth','usdt') THEN RAISE EXCEPTION 'Invalid withdrawal'; END IF;
 INSERT INTO public.withdrawal_requests(telegram_id,amount_inr,method,payout_address,status,ledger_hold) VALUES(_chat_id,_amount,_method,_address,'pending',true) RETURNING id INTO request_id;
 PERFORM public.adjust_wallet_balance(_chat_id,'INR',-_amount,'withdrawal_hold',request_id::text,'Withdrawal requested');
 UPDATE public.customer_wallets SET total_withdrawn=total_withdrawn-_amount WHERE telegram_id=_chat_id;
 UPDATE public.sell_sessions SET state='idle',phone_number=NULL,withdrawal_method=NULL,updated_at=now() WHERE chat_id=_chat_id;
 RETURN jsonb_build_object('id',request_id);
END; $$;
REVOKE ALL ON FUNCTION public.request_seller_withdrawal(text,numeric,text,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.request_seller_withdrawal(text,numeric,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.resolve_seller_withdrawal(_id uuid,_paid boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w public.withdrawal_requests;
BEGIN
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR w.status <> 'pending' THEN RAISE EXCEPTION 'Withdrawal no longer pending'; END IF;
 IF _paid THEN UPDATE public.customer_wallets SET total_withdrawn=total_withdrawn+w.amount_inr,updated_at=now() WHERE telegram_id=w.telegram_id;
 ELSE
 PERFORM public.adjust_wallet_balance(w.telegram_id,'INR',w.amount_inr,'withdrawal_refund',_id::text,'Withdrawal rejected');
 UPDATE public.customer_wallets SET total_earned=total_earned-w.amount_inr WHERE telegram_id=w.telegram_id;
 END IF;
 UPDATE public.withdrawal_requests SET status=CASE WHEN _paid THEN 'paid' ELSE 'rejected' END,resolved_at=now() WHERE id=_id;
 RETURN to_jsonb(w);
END; $$;
REVOKE ALL ON FUNCTION public.resolve_seller_withdrawal(uuid,boolean) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.resolve_seller_withdrawal(uuid,boolean) TO service_role;