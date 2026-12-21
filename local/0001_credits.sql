-- The local migration runner wraps each file in a single transaction.
-- id keeps the legacy catalogue keys. Only (standard, reg) identifies a registration.
CREATE TABLE credit_projects (
 id TEXT PRIMARY KEY, reg TEXT NOT NULL, standard TEXT NOT NULL, title TEXT NOT NULL,
 type TEXT NOT NULL, provinces TEXT NOT NULL CHECK(json_valid(provinces)),
 state TEXT NOT NULL, method TEXT, registered TEXT NOT NULL, developer TEXT NOT NULL,
 url TEXT NOT NULL, checked TEXT NOT NULL, UNIQUE(standard,reg)
) STRICT;
CREATE TABLE credit_areas (
 project TEXT NOT NULL REFERENCES credit_projects(id), code TEXT NOT NULL,
 level TEXT NOT NULL CHECK(level IN ('site','plot','group')), name TEXT NOT NULL,
 rai REAL CHECK(rai>0), source TEXT NOT NULL, PRIMARY KEY(project,code)
) STRICT;
-- Statements on the project page and certification evidence are distinct from available units.
CREATE TABLE credit_rounds (
 project TEXT NOT NULL REFERENCES credit_projects(id), seq INTEGER NOT NULL CHECK(seq>0),
 start TEXT NOT NULL, end TEXT NOT NULL, approved TEXT NOT NULL, requested INTEGER NOT NULL CHECK(requested>0),
 certified INTEGER CHECK(certified>0), proof TEXT, PRIMARY KEY(project,seq),
 CHECK(start<=end AND end<=approved), CHECK((certified IS NULL)=(proof IS NULL))
) STRICT;
-- One row represents a distinct verified serial range. Stock is initially empty.
CREATE TABLE credit_lots (
 id TEXT PRIMARY KEY, project TEXT NOT NULL, seq INTEGER NOT NULL,
 series TEXT NOT NULL CHECK(length(trim(series))>0), first_no INTEGER NOT NULL CHECK(first_no>0),
 last_no INTEGER NOT NULL CHECK(last_no>=first_no AND last_no<=9007199254740991),
 vintage INTEGER NOT NULL, balance INTEGER NOT NULL CHECK(balance BETWEEN 0 AND last_no-first_no+1),
 status TEXT NOT NULL CHECK(status IN ('active','held','retired','cancelled')),
 verified_at TEXT NOT NULL, registry_ref TEXT NOT NULL CHECK(length(trim(registry_ref))>0),
 FOREIGN KEY(project,seq) REFERENCES credit_rounds(project,seq),
 UNIQUE(series,first_no), CHECK(status NOT IN ('retired','cancelled') OR balance=0)
) STRICT;
CREATE TRIGGER check_lot BEFORE INSERT ON credit_lots BEGIN
 SELECT CASE WHEN EXISTS (SELECT 1 FROM credit_lots WHERE series=NEW.series
  AND first_no<=NEW.last_no AND last_no>=NEW.first_no)
 THEN RAISE(ABORT,'overlapping serials') END;
 SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM credit_rounds r
  WHERE r.project=NEW.project AND r.seq=NEW.seq
  AND NEW.vintage BETWEEN CAST(substr(r.start,1,4) AS INTEGER) AND CAST(substr(r.end,1,4) AS INTEGER)
  AND r.certified >= NEW.last_no-NEW.first_no+1 + COALESCE((SELECT sum(last_no-first_no+1)
  FROM credit_lots l WHERE l.project=r.project AND l.seq=r.seq),0))
 THEN RAISE(ABORT,'check certificate, vintage and issued quantity') END;
END;
CREATE TRIGGER stable_lot BEFORE UPDATE OF id,project,seq,series,first_no,last_no,vintage ON credit_lots
 BEGIN SELECT RAISE(ABORT,'immutable lot identity'); END;
-- One reviewed net offer per lot. No duplicate seller listings for one range.
CREATE TABLE credit_offers (
 lot TEXT PRIMARY KEY REFERENCES credit_lots(id), seller TEXT NOT NULL CHECK(length(trim(seller))>0),
 units INTEGER NOT NULL CHECK(units>0), satang INTEGER NOT NULL CHECK(satang BETWEEN 1 AND 100000000),
 confirmed_at TEXT NOT NULL, expires_at TEXT NOT NULL, evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),
 reviewed_by TEXT NOT NULL CHECK(length(trim(reviewed_by))>0),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), CHECK(confirmed_at<expires_at)
) STRICT;
CREATE INDEX round_by_date ON credit_rounds(approved);
CREATE INDEX lots_by_project ON credit_lots(project,seq);
