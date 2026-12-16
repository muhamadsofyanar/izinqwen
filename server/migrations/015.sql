CREATE TABLE IF NOT EXISTS v15_config(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS v15_account(uid INTEGER PRIMARY KEY,verified TEXT,second INTEGER DEFAULT 0,denied TEXT DEFAULT '[]');
CREATE TABLE IF NOT EXISTS v15_codes(uid INTEGER,purpose TEXT,digest TEXT,expires INTEGER,tries INTEGER DEFAULT 0,PRIMARY KEY(uid,purpose));
CREATE TABLE IF NOT EXISTS v15_forms(service INTEGER PRIMARY KEY,fields TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS v15_submissions(id INTEGER PRIMARY KEY,uid INTEGER,service INTEGER,title TEXT,answers TEXT,at TEXT,token TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS v15_alerts(doc INTEGER,expiry TEXT,uid INTEGER,PRIMARY KEY(doc,expiry,uid));
CREATE TABLE IF NOT EXISTS v15_ref(reg INTEGER PRIMARY KEY,partner INTEGER);
CREATE TABLE IF NOT EXISTS v15_payouts(oid INTEGER PRIMARY KEY,partner INTEGER,amount INTEGER,at TEXT,actor INTEGER);
CREATE TABLE IF NOT EXISTS v15_prices(service INTEGER,tier TEXT,price INTEGER CHECK(price>0),PRIMARY KEY(service,tier));
CREATE INDEX IF NOT EXISTS v15_exp ON documents(archived,expires_at);
CREATE INDEX IF NOT EXISTS v15_history ON audit(user_id,at);
CREATE INDEX IF NOT EXISTS v15_orders ON orders(client_id,partner_id);
CREATE INDEX IF NOT EXISTS v15_sessions ON sessions(user_id);
CREATE TABLE IF NOT EXISTS v15_text(k TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS v15_webtrash(id INTEGER PRIMARY KEY,original INTEGER,body TEXT,at TEXT);
CREATE TABLE IF NOT EXISTS v15_rates(oid INTEGER PRIMARY KEY,partner INTEGER,rate INTEGER);
CREATE TRIGGER IF NOT EXISTS v15_rate_insert AFTER INSERT ON orders
BEGIN
 INSERT OR IGNORE INTO v15_rates(oid,partner,rate)
 SELECT NEW.id,p.id,CAST(json_extract(c.body,'$.commission') AS INTEGER)
 FROM v15_config c JOIN partners p ON p.id=COALESCE(NEW.partner_id,(SELECT partner_id FROM clients WHERE id=NEW.client_id))
 WHERE p.model='komisi' AND p.status='active' AND p.archived=0 AND CAST(json_extract(c.body,'$.commission') AS INTEGER) BETWEEN 1 AND 100;
END;
CREATE TABLE IF NOT EXISTS v15_job(name TEXT PRIMARY KEY,day TEXT,folder TEXT);
