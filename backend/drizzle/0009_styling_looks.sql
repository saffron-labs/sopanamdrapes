-- Each saree can set a photo and accessories for the Styling Room's three looks (Classic pairing, Light touch, Full bridal).
-- Shape: {"default": {"photo": "https://…", "ornaments": ["OR00003"]}, "light": {…}, "bridal": {…}}. Empty = storefront defaults.
ALTER TABLE "sarees" ADD COLUMN "styling_looks" jsonb DEFAULT '{}'::jsonb NOT NULL;
