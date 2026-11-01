CREATE OR REPLACE FUNCTION public.release_prepared_inventory(_order_id text,_claim uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders;
BEGIN
 SELECT * INTO o FROM public.orders WHERE order_id=_order_id FOR UPDATE;
 IF NOT FOUND OR o.delivery_claim IS DISTINCT FROM _claim OR o.delivery_state <> 'preparing' THEN RETURN false; END IF;
 UPDATE public.account_inventory SET status='available',order_id=NULL,allocated_at=NULL WHERE order_id=_order_id AND status='allocated';
 UPDATE public.orders SET delivery_claim=NULL,delivery_state=NULL WHERE id=o.id;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.release_prepared_inventory(text,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.release_prepared_inventory(text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.reject_seller_submission(_id uuid,_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.account_submissions;
BEGIN
 SELECT * INTO s FROM public.account_submissions WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR s.status='rejected' THEN RAISE EXCEPTION 'Submission no longer eligible'; END IF;
 IF s.status='approved' AND s.credited_at IS NOT NULL THEN
 PERFORM public.adjust_wallet_balance(s.seller_telegram_id,'INR',-s.price_inr,'seller_reversal',s.id::text,'Submission rejected');
 UPDATE public.customer_wallets SET total_earned=total_earned-s.price_inr,total_withdrawn=total_withdrawn-s.price_inr WHERE telegram_id=s.seller_telegram_id;
 END IF;
 UPDATE public.account_submissions SET status='rejected',notes=left(_reason,2000) WHERE id=_id;
 RETURN jsonb_build_object('id',s.id,'seller_telegram_id',s.seller_telegram_id,'phone_number',s.phone_number,'price_inr',s.price_inr);
END; $$;
REVOKE ALL ON FUNCTION public.reject_seller_submission(uuid,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.reject_seller_submission(uuid,text) TO service_role;
COMMENT ON COLUMN public.account_submissions.session_string IS 'AES-GCM encrypted envelope; decrypt only in authorized server-side export.';
COMMENT ON COLUMN public.sell_sessions.mtproto_session IS 'AES-GCM encrypted envelope; decrypt only in server-side seller login flow.';