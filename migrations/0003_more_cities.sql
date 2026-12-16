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
