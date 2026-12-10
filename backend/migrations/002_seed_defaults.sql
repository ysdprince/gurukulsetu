-- Seed default student platforms so multi-platform architecture works out-of-the-box
INSERT INTO platforms (platform_key, name, primary_url, api_key_hash, is_active, description)
VALUES
  (
    'learn-gurukulsetu',
    'GurukulSetu Learning',
    'http://localhost:5173',
    'default-dev-learn-key',
    TRUE,
    'Primary GurukulSetu Student Learning Portal (learn.gurukulsetu.com)'
  ),
  (
    'academy-gurukulsetu',
    'GurukulSetu Academy',
    'http://localhost:5175',
    'default-dev-academy-key',
    TRUE,
    'Secondary GurukulSetu Academy Portal (academy.gurukulsetu.com)'
  )
ON CONFLICT (platform_key) DO NOTHING;

INSERT INTO platform_domains (platform_id, domain, is_primary)
SELECT id, 'localhost:5173', TRUE FROM platforms WHERE platform_key = 'learn-gurukulsetu'
ON CONFLICT (domain) DO NOTHING;

INSERT INTO platform_domains (platform_id, domain, is_primary)
SELECT id, 'learn.gurukulsetu.com', FALSE FROM platforms WHERE platform_key = 'learn-gurukulsetu'
ON CONFLICT (domain) DO NOTHING;

INSERT INTO platform_domains (platform_id, domain, is_primary)
SELECT id, 'localhost:5175', TRUE FROM platforms WHERE platform_key = 'academy-gurukulsetu'
ON CONFLICT (domain) DO NOTHING;

INSERT INTO platform_domains (platform_id, domain, is_primary)
SELECT id, 'academy.gurukulsetu.com', FALSE FROM platforms WHERE platform_key = 'academy-gurukulsetu'
ON CONFLICT (domain) DO NOTHING;
