-- Apply after migration 004 and before deploying the new payment API.
-- Payment ledger and subscription updates are committed in one transaction.
CREATE OR REPLACE FUNCTION public.activate_verified_payment(
  p_user_id uuid, p_order_id text, p_payment_id text, p_plan text, p_amount integer, p_currency text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  inserted_id uuid;
  existing_payment public.payments%ROWTYPE;
  old_plan text;
  old_end timestamptz;
  started timestamptz := now();
  expires timestamptz;
BEGIN
  IF p_user_id IS NULL OR p_order_id IS NULL OR p_payment_id IS NULL
    OR p_plan IS NULL OR p_plan NOT IN ('monthly','yearly')
    OR p_amount IS NULL OR p_amount <= 0 OR p_currency IS DISTINCT FROM 'INR' THEN
    RAISE EXCEPTION 'Invalid verified payment parameters';
  END IF;

  SELECT plan, subscription_end INTO old_plan, old_end
  FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment account profile not found'; END IF;

  INSERT INTO public.payments (user_id, order_id, payment_id, plan, amount, currency, status)
  VALUES (p_user_id, p_order_id, p_payment_id, p_plan, p_amount, p_currency, 'success')
  ON CONFLICT (payment_id) DO NOTHING RETURNING id INTO inserted_id;
  IF inserted_id IS NULL THEN
    SELECT * INTO existing_payment FROM public.payments WHERE payment_id = p_payment_id;
    IF existing_payment.user_id IS DISTINCT FROM p_user_id OR existing_payment.order_id IS DISTINCT FROM p_order_id
      OR existing_payment.plan IS DISTINCT FROM p_plan OR existing_payment.amount IS DISTINCT FROM p_amount
      OR existing_payment.currency IS DISTINCT FROM p_currency OR existing_payment.status IS DISTINCT FROM 'success' THEN
      RAISE EXCEPTION 'Payment conflicts with existing ledger record';
    END IF;
    RETURN 'already_processed';
  END IF;

  -- Extend same-plan renewals rather than discarding the remaining paid term.
  IF old_plan = p_plan AND old_end > started THEN started := old_end; END IF;
  expires := started + CASE WHEN p_plan = 'yearly' THEN interval '1 year' ELSE interval '1 month' END;

  UPDATE public.profiles SET plan = p_plan, subscription_status = 'active',
    subscription_end = expires, updated_at = now() WHERE id = p_user_id;

  INSERT INTO public.subscriptions (user_id, plan, status, current_period_start, current_period_end,
    razorpay_order_id, razorpay_payment_id, started_at, expires_at, updated_at)
  VALUES (p_user_id, p_plan, 'active', started, expires, p_order_id, p_payment_id, started, expires, now())
  ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, status = 'active',
    current_period_start = EXCLUDED.current_period_start, current_period_end = EXCLUDED.current_period_end,
    razorpay_order_id = EXCLUDED.razorpay_order_id, razorpay_payment_id = EXCLUDED.razorpay_payment_id,
    started_at = EXCLUDED.started_at, expires_at = EXCLUDED.expires_at, updated_at = now();
  RETURN 'activated';
END;
$$;
REVOKE ALL ON FUNCTION public.activate_verified_payment(uuid,text,text,text,integer,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_verified_payment(uuid,text,text,text,integer,text) TO service_role;
