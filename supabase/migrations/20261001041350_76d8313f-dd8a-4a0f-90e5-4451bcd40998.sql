ALTER TABLE public.notification_settings
ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'english';

UPDATE public.notification_settings
SET language = 'english'
WHERE language NOT IN ('english', 'hindi');

CREATE OR REPLACE FUNCTION public.validate_notification_language()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.language NOT IN ('english', 'hindi') THEN
    RAISE EXCEPTION 'Notification language must be english or hindi';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_notification_language ON public.notification_settings;
CREATE TRIGGER validate_notification_language
BEFORE INSERT OR UPDATE OF language ON public.notification_settings
FOR EACH ROW EXECUTE FUNCTION public.validate_notification_language();