-- Sample content. Safe to edit or delete from the dashboard after launch.
INSERT OR REPLACE INTO settings (key, value) VALUES
 ('site_name','Urban Key Realtors'),
 ('tagline','Homes, investments and paperwork handled end to end, in three markets.'),
 ('hero_eyebrow','Lebanon · Cyprus · UAE'),
 ('hero_title','The right key, in the right city.'),
 ('hero_subtitle','Search ready and off-plan homes, offices and shops for sale or rent. One advisor stays with you from the first viewing to the final signature.'),
 ('phone_primary','+961 00 000 000'),
 ('phone_secondary','+971 00 000 0000'),
 ('whatsapp','96100000000'),
 ('email','info@example.com'),
 ('address','Beirut, Lebanon'),
 ('office_hours','Mon to Sat, 9:00 to 18:00'),
 ('instagram',''),
 ('facebook',''),
 ('linkedin',''),
 ('currency_symbol','$'),
 ('about_title','A small team with long local roots'),
 ('about_body','We help buyers, sellers, tenants and investors move with confidence across Lebanon, Cyprus and the UAE.

Every client works with one advisor who knows the neighbourhoods, the developers and the government offices. That same person arranges viewings, negotiates the terms and follows the file until the keys change hands.

## What we promise
Straight answers about price and condition. Listings we have visited ourselves. Fees agreed in writing before any work starts.'),
 ('cta_title','Thinking of selling or renting out?'),
 ('cta_body','Tell us about your property and we will come back within one working day with a valuation and a marketing plan.');

INSERT INTO countries (id, slug, name, blurb, image, sort) VALUES
 (1,'lebanon','Lebanon','Beirut apartments, mountain villas and ski chalets.','https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200&q=70&auto=format&fit=crop',1),
 (2,'cyprus','Cyprus','Coastal homes and EU residency-friendly investments.','https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1200&q=70&auto=format&fit=crop',2),
 (3,'uae','UAE','Off-plan launches and ready units in Dubai, Abu Dhabi and Sharjah.','https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1200&q=70&auto=format&fit=crop',3);

INSERT INTO cities (id, country_id, name) VALUES
 (1,1,'Beirut'),(2,1,'Broummana'),(3,1,'Faqra'),(4,1,'Jounieh'),
 (5,2,'Limassol'),(6,2,'Paphos'),(7,2,'Larnaca'),(8,2,'Nicosia'),
 (9,3,'Dubai'),(10,3,'Abu Dhabi'),(11,3,'Sharjah');

INSERT INTO properties (id, slug, title, purpose, status, rent_term, category, type, country_id, city_id, neighborhood, price, bedrooms, bathrooms, size_m2, description, features, cover_image, featured) VALUES
 (1,'gemmayzeh-loft-with-terrace','Loft with a private terrace in Gemmayzeh','sale','ready',NULL,'residential','Apartment',1,1,'Gemmayzeh',540000,2,2,165,
  'A restored top-floor loft on a quiet stair street, a short walk from the cafés of Gemmayzeh and Mar Mikhael.

High ceilings, original arched windows and a 40 m² terrace facing the port. The building has a generator, a lift and one covered parking space.',
  'Private terrace
24/7 electricity
Lift
Covered parking
Renovated kitchen','https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=70&auto=format&fit=crop',1),
 (2,'broummana-stone-villa','Stone villa with garden in Broummana','sale','ready',NULL,'residential','Villa',1,2,'Upper Broummana',1180000,5,4,480,
  'A family villa built in local stone on a 1,200 m² plot with mature pine trees and views down to the coast.

The ground floor opens onto a covered terrace and garden. Upstairs are four bedrooms, and a separate studio sits above the garage.',
  'Garden
Sea view
Fireplace
Staff room
Double garage','https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=70&auto=format&fit=crop',1),
 (3,'faqra-chalet-winter-season','Ski-in chalet for the winter season, Faqra','rent','ready','monthly','residential','Chalet',1,3,'Faqra Club',3200,3,2,140,
  'A warm three-bedroom chalet a few minutes from the lifts, fully furnished and ready for the season.',
  'Fully furnished
Fireplace
Club access
Ski storage','https://images.unsplash.com/photo-1518780664697-55e3ad937233?w=1200&q=70&auto=format&fit=crop',0),
 (4,'beirut-central-office-floor','Open-plan office floor, Beirut Central District','rent','ready','yearly','commercial','Office',1,1,'Beirut Central District',38000,NULL,2,260,
  'A full floor in a managed office building, delivered with raised floors, meeting rooms and a reception area.',
  'Raised floors
Meeting rooms
Backup power
Underground parking','https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200&q=70&auto=format&fit=crop',0),
 (5,'limassol-marina-offplan-apartment','Off-plan apartment by the marina, Limassol','sale','offplan',NULL,'residential','Apartment',2,5,'Marina district',465000,2,2,110,
  'A two-bedroom apartment in a new waterfront project, with a 30/70 payment plan and handover scheduled for 2028.',
  'Payment plan
Sea view
Pool
Gym
Concierge','https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&q=70&auto=format&fit=crop',1),
 (6,'paphos-hillside-villa-pool','Hillside villa with pool, Paphos','sale','ready',NULL,'residential','Villa',2,6,'Peyia',865000,4,3,290,
  'A modern villa with an infinity pool and wide sunset views over the Coral Bay coastline.',
  'Private pool
Sea view
Solar panels
Smart home','https://images.unsplash.com/photo-1613977257363-707ba9348227?w=1200&q=70&auto=format&fit=crop',1),
 (7,'larnaca-seafront-flat','Seafront flat near the promenade, Larnaca','rent','ready','yearly','residential','Apartment',2,7,'Seafront',19800,2,1,85,
  'A bright two-bedroom flat with a balcony over the promenade, offered on a one-year lease.',
  'Balcony
Furnished
Walk to beach','https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200&q=70&auto=format&fit=crop',0),
 (8,'nicosia-corner-retail-unit','Corner retail unit, central Nicosia','sale','ready',NULL,'commercial','Shop',2,8,'Old town',325000,NULL,1,95,
  'A ground-floor corner shop with two glass frontages on a busy pedestrian street.',
  'Corner position
Double frontage
Storage mezzanine','https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200&q=70&auto=format&fit=crop',0),
 (9,'dubai-hills-offplan-villa','Off-plan villa on the park, Dubai Hills','sale','offplan',NULL,'residential','Villa',3,9,'Dubai Hills Estate',2350000,4,5,360,
  'A four-bedroom villa backing onto the central park, sold with a developer payment plan through handover.',
  'Payment plan
Park view
Private garden
Maid room','https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1200&q=70&auto=format&fit=crop',1),
 (10,'downtown-dubai-skyline-apartment','Skyline apartment in Downtown Dubai','sale','ready',NULL,'residential','Apartment',3,9,'Downtown',760000,1,2,92,
  'A one-bedroom apartment on a high floor with floor-to-ceiling windows and views of the fountain district.',
  'High floor
Pool
Gym
Metro nearby','https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=70&auto=format&fit=crop',0),
 (11,'saadiyat-family-apartment','Family apartment near the beach, Saadiyat','rent','ready','yearly','residential','Apartment',3,10,'Saadiyat Island',46000,3,3,180,
  'A spacious three-bedroom apartment close to the beach, schools and the cultural district.',
  'Beach access
Kids play area
Covered parking','https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=1200&q=70&auto=format&fit=crop',0),
 (12,'sharjah-main-road-showroom','Main-road showroom, Sharjah','rent','ready','monthly','commercial','Showroom',3,11,'Industrial Area',8500,NULL,1,400,
  'A double-height showroom with a long glass frontage and customer parking on a main road.',
  'Double height
Glass frontage
Customer parking','https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&q=70&auto=format&fit=crop',0);

INSERT INTO property_images (property_id, src, sort)
SELECT id, cover_image, 0 FROM properties;
INSERT INTO property_images (property_id, src, sort) VALUES
 (1,'https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=1200&q=70&auto=format&fit=crop',1),
 (1,'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200&q=70&auto=format&fit=crop',2),
 (2,'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200&q=70&auto=format&fit=crop',1),
 (2,'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1200&q=70&auto=format&fit=crop',2),
 (6,'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1200&q=70&auto=format&fit=crop',1),
 (9,'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=70&auto=format&fit=crop',1);

INSERT INTO services (title, body, sort) VALUES
 ('Buy','Ready homes and off-plan projects, shortlisted to your brief. We arrange viewings, check the paperwork and negotiate the price and payment plan.',1),
 ('Sell & rent out','A free valuation, proper photography and a listing on our site and partner portals, then negotiation through to signing.',2),
 ('Registration','Title transfers, clearance certificates and filings with the land registry, municipality and tax office, handled for you.',3);

INSERT INTO faqs (question, answer, sort) VALUES
 ('Do you charge buyers a fee?','Fees depend on the country and the deal. We confirm them in writing before any work starts, so there are no surprises.',1),
 ('Can I buy off-plan from abroad?','Yes. We can run viewings by video call, review the contract with you and handle the paperwork with a power of attorney.',2),
 ('How fast can I book a viewing?','Usually within two working days. Send us a message or a WhatsApp with the listing you like.',3),
 ('Do you handle commercial property?','Yes: offices, shops, showrooms, warehouses and land, for sale and for rent.',4),
 ('Which areas do you cover?','Lebanon, Cyprus and the UAE. Ask us about off-market listings that are not on the website.',5);

-- Main cities and areas for the three markets. Safe to re-run: existing cities are kept.

INSERT OR IGNORE INTO cities (country_id, name)
SELECT c.id, v.column1 FROM countries c, (VALUES
  ('Beirut'),
  ('Achrafieh'),
  ('Hamra'),
  ('Verdun'),
  ('Jounieh'),
  ('Kaslik'),
  ('Dbayeh'),
  ('Antelias'),
  ('Jal El Dib'),
  ('Zalka'),
  ('Sin El Fil'),
  ('Hazmieh'),
  ('Baabda'),
  ('Mansourieh'),
  ('Rabieh'),
  ('Naccache'),
  ('Beit Mery'),
  ('Broummana'),
  ('Bikfaya'),
  ('Ajaltoun'),
  ('Faqra'),
  ('Faraya'),
  ('Kfardebian'),
  ('Byblos'),
  ('Batroun'),
  ('Tripoli'),
  ('Ehden'),
  ('Aley'),
  ('Bhamdoun'),
  ('Sidon'),
  ('Tyre'),
  ('Zahle'),
  ('Chouf'),
  ('Damour')
) v WHERE c.slug = 'lebanon';

INSERT OR IGNORE INTO cities (country_id, name)
SELECT c.id, v.column1 FROM countries c, (VALUES
  ('Limassol'),
  ('Paphos'),
  ('Larnaca'),
  ('Nicosia'),
  ('Ayia Napa'),
  ('Protaras'),
  ('Paralimni'),
  ('Germasogeia'),
  ('Peyia'),
  ('Coral Bay'),
  ('Tala'),
  ('Kissonerga'),
  ('Polis'),
  ('Pissouri'),
  ('Oroklini'),
  ('Strovolos')
) v WHERE c.slug = 'cyprus';

INSERT OR IGNORE INTO cities (country_id, name)
SELECT c.id, v.column1 FROM countries c, (VALUES
  ('Dubai'),
  ('Abu Dhabi'),
  ('Sharjah'),
  ('Ajman'),
  ('Ras Al Khaimah'),
  ('Fujairah'),
  ('Umm Al Quwain'),
  ('Al Ain')
) v WHERE c.slug = 'uae';
