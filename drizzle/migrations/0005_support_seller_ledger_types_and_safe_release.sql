ALTER TABLE public.wallet_transactions DROP CONSTRAINT wallet_transactions_type_check;
ALTER TABLE public.wallet_transactions ADD CONSTRAINT wallet_transactions_type_check CHECK (type IN ('topup','admin_credit','admin_debit','order_payment','refund','seller_credit','seller_reversal','withdrawal_hold','withdrawal_refund'));
CREATE OR REPLACE FUNCTION public.release_prepared_inventory(_order_id text,_claim uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders;
BEGIN
 SELECT * INTO o FROM public.orders WHERE order_id=_order_id FOR UPDATE;
 IF NOT FOUND OR o.delivery_claim IS DISTINCT FROM _claim OR o.delivery_state <> 'preparing' OR o.status NOT IN ('approved','payment_received') OR o.delivered_at IS NOT NULL OR o.delivery_file_path IS NOT NULL THEN RETURN false; END IF;
 UPDATE public.account_inventory SET status='available',order_id=NULL,allocated_at=NULL WHERE order_id=_order_id AND status='allocated';
 UPDATE public.orders SET delivery_claim=NULL,delivery_state=NULL WHERE id=o.id;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.release_prepared_inventory(text,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.release_prepared_inventory(text,uuid) TO service_role;