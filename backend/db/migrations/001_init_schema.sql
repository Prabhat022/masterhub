-- MasterHub initial schema. All data in this project is fake.

CREATE TABLE users (
  id            INT NOT NULL AUTO_INCREMENT,
  email         VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  role          ENUM('ANALYST','REVIEWER','ADMIN') NOT NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at    DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE products (
  id          INT NOT NULL AUTO_INCREMENT,
  sku         VARCHAR(40) NOT NULL,
  name        VARCHAR(200) NOT NULL,
  category    VARCHAR(80) NOT NULL,
  uom         VARCHAR(20) NOT NULL,
  unit_price  DECIMAL(12,2) NOT NULL DEFAULT 0,
  status      ENUM('DRAFT','SUBMITTED','APPROVED','REJECTED') NOT NULL DEFAULT 'DRAFT',
  version     INT NOT NULL DEFAULT 1,
  created_by  INT NOT NULL,
  updated_by  INT NULL,
  created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_sku (sku),
  KEY ix_products_status (status),
  KEY ix_products_category (category),
  KEY ix_products_name (name),
  CONSTRAINT fk_products_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT fk_products_updated_by FOREIGN KEY (updated_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vendors (
  id          INT NOT NULL AUTO_INCREMENT,
  code        VARCHAR(40) NOT NULL,
  name        VARCHAR(200) NOT NULL,
  email       VARCHAR(190) NULL,
  phone       VARCHAR(30) NULL,
  country     CHAR(2) NOT NULL,
  city        VARCHAR(80) NULL,
  status      ENUM('DRAFT','SUBMITTED','APPROVED','REJECTED') NOT NULL DEFAULT 'DRAFT',
  version     INT NOT NULL DEFAULT 1,
  created_by  INT NOT NULL,
  updated_by  INT NULL,
  created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_vendors_code (code),
  KEY ix_vendors_status (status),
  KEY ix_vendors_name (name),
  CONSTRAINT fk_vendors_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT fk_vendors_updated_by FOREIGN KEY (updated_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE approval_requests (
  id            INT NOT NULL AUTO_INCREMENT,
  entity_type   ENUM('PRODUCT','VENDOR') NOT NULL,
  entity_id     INT NOT NULL,
  status        ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  submitted_by  INT NOT NULL,
  submitted_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  decided_by    INT NULL,
  decided_at    DATETIME(6) NULL,
  comment       VARCHAR(500) NULL,
  PRIMARY KEY (id),
  KEY ix_approvals_entity (entity_type, entity_id),
  KEY ix_approvals_status (status, submitted_at),
  CONSTRAINT fk_approvals_submitted_by FOREIGN KEY (submitted_by) REFERENCES users (id),
  CONSTRAINT fk_approvals_decided_by FOREIGN KEY (decided_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id           BIGINT NOT NULL AUTO_INCREMENT,
  entity_type  ENUM('PRODUCT','VENDOR') NOT NULL,
  entity_id    INT NOT NULL,
  action       VARCHAR(30) NOT NULL,
  actor_id     INT NOT NULL,
  before_data  JSON NULL,
  after_data   JSON NULL,
  created_at   DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY ix_audit_entity (entity_type, entity_id, created_at),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  id           BIGINT NOT NULL AUTO_INCREMENT,
  user_id      INT NOT NULL,
  type         VARCHAR(40) NOT NULL,
  message      VARCHAR(300) NOT NULL,
  entity_type  ENUM('PRODUCT','VENDOR') NULL,
  entity_id    INT NULL,
  is_read      TINYINT(1) NOT NULL DEFAULT 0,
  created_at   DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY ix_notifications_user (user_id, is_read, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE export_jobs (
  id            CHAR(36) NOT NULL,
  entity_type   ENUM('PRODUCT','VENDOR') NOT NULL,
  status        ENUM('QUEUED','RUNNING','DONE','FAILED') NOT NULL DEFAULT 'QUEUED',
  requested_by  INT NOT NULL,
  filters       JSON NULL,
  row_count     INT NULL,
  file_path     VARCHAR(300) NULL,
  error         VARCHAR(500) NULL,
  created_at    DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  finished_at   DATETIME(6) NULL,
  PRIMARY KEY (id),
  KEY ix_export_jobs_user (requested_by, created_at),
  CONSTRAINT fk_export_jobs_user FOREIGN KEY (requested_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
