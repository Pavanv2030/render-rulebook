CREATE OR REPLACE FUNCTION public.release_rejected_delivery(_order_id text,_claim uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders;
BEGIN
 SELECT * INTO o FROM public.orders WHERE order_id=_order_id FOR UPDATE;
 IF NOT FOUND OR o.delivery_claim IS DISTINCT FROM _claim OR o.delivery_state NOT IN ('preparing','sending') OR o.status NOT IN ('approved','payment_received') OR o.delivered_at IS NOT NULL THEN RETURN false; END IF;
 UPDATE public.account_inventory SET status='available',order_id=NULL,allocated_at=NULL WHERE order_id=_order_id AND status='allocated';
 UPDATE public.orders SET delivery_claim=NULL,delivery_state=NULL,delivery_file_path=NULL WHERE id=o.id;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.release_rejected_delivery(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.release_rejected_delivery(text,uuid) TO service_role;