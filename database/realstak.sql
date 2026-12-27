CREATE DATABASE IF NOT EXISTS realstak_stock
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE realstak_stock;

CREATE TABLE IF NOT EXISTS roles (
  id_role TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(20) NOT NULL,
  PRIMARY KEY (id_role),
  UNIQUE KEY uq_roles_code (code),
  CONSTRAINT chk_roles_code CHECK (code IN ('RESPONSABLE', 'UTILISATEUR'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS services (
  id_service SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom VARCHAR(100) NOT NULL,
  actif TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_service),
  UNIQUE KEY uq_services_nom (nom)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS utilisateurs (
  id_utilisateur BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_role TINYINT UNSIGNED NOT NULL,
  id_service SMALLINT UNSIGNED NULL,
  nom VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  mot_de_passe_hash VARCHAR(255) NOT NULL,
  actif TINYINT(1) NOT NULL DEFAULT 1,
  cree_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modifie_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_utilisateur),
  UNIQUE KEY uq_utilisateurs_email (email),
  KEY idx_utilisateurs_service (id_service),
  CONSTRAINT fk_utilisateurs_role
    FOREIGN KEY (id_role) REFERENCES roles (id_role)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_utilisateurs_service
    FOREIGN KEY (id_service) REFERENCES services (id_service)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id_categorie SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom VARCHAR(100) NOT NULL,
  actif TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_categorie),
  UNIQUE KEY uq_categories_nom (nom)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS unites (
  id_unite SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom VARCHAR(60) NOT NULL,
  autorise_decimales TINYINT(1) NOT NULL DEFAULT 0,
  actif TINYINT(1) NOT NULL DEFAULT 1,
  cree_par BIGINT UNSIGNED NULL,
  cree_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_unite),
  UNIQUE KEY uq_unites_nom (nom),
  KEY idx_unites_createur (cree_par),
  CONSTRAINT fk_unites_createur
    FOREIGN KEY (cree_par) REFERENCES utilisateurs (id_utilisateur)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS produits (
  id_produit BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reference VARCHAR(50) NOT NULL,
  id_categorie SMALLINT UNSIGNED NOT NULL,
  id_unite SMALLINT UNSIGNED NOT NULL,
  nom VARCHAR(160) NOT NULL,
  stock_actuel DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  stock_minimum DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  emplacement VARCHAR(120) NULL,
  actif TINYINT(1) NOT NULL DEFAULT 1,
  cree_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modifie_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_produit),
  UNIQUE KEY uq_produits_reference (reference),
  KEY idx_produits_categorie (id_categorie),
  KEY idx_produits_unite (id_unite),
  KEY idx_produits_actif_nom (actif, nom),
  CONSTRAINT fk_produits_categorie
    FOREIGN KEY (id_categorie) REFERENCES categories (id_categorie)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_produits_unite
    FOREIGN KEY (id_unite) REFERENCES unites (id_unite)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_produits_stock CHECK (stock_actuel >= 0),
  CONSTRAINT chk_produits_seuil CHECK (stock_minimum >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS operations (
  id_operation BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  numero_operation VARCHAR(40) NOT NULL,
  type_operation ENUM('ENTREE', 'CONSOMMATION', 'AJUSTEMENT') NOT NULL,
  date_heure_operation DATETIME(3) NOT NULL,
  id_auteur BIGINT UNSIGNED NOT NULL,
  id_service SMALLINT UNSIGNED NULL,
  motif TEXT NULL,
  annulee_le DATETIME(3) NULL,
  annulee_par BIGINT UNSIGNED NULL,
  operation_annulation_id BIGINT UNSIGNED NULL,
  cree_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_operation),
  UNIQUE KEY uq_operations_numero (numero_operation),
  UNIQUE KEY uq_operations_annulation (operation_annulation_id),
  KEY idx_operations_date (date_heure_operation),
  KEY idx_operations_auteur_date (id_auteur, date_heure_operation),
  KEY idx_operations_service_date (id_service, date_heure_operation),
  KEY idx_operations_annulee_par (annulee_par),
  CONSTRAINT fk_operations_auteur
    FOREIGN KEY (id_auteur) REFERENCES utilisateurs (id_utilisateur)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_operations_service
    FOREIGN KEY (id_service) REFERENCES services (id_service)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_operations_annulee_par
    FOREIGN KEY (annulee_par) REFERENCES utilisateurs (id_utilisateur)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_operations_annulation
    FOREIGN KEY (operation_annulation_id) REFERENCES operations (id_operation)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS lignes_operation (
  id_operation BIGINT UNSIGNED NOT NULL,
  numero_ligne SMALLINT UNSIGNED NOT NULL,
  id_produit BIGINT UNSIGNED NOT NULL,
  quantite_mouvement DECIMAL(12,3) NOT NULL,
  stock_avant DECIMAL(12,3) NOT NULL,
  stock_apres DECIMAL(12,3) NOT NULL,
  PRIMARY KEY (id_operation, numero_ligne),
  UNIQUE KEY uq_lignes_operation_produit (id_operation, id_produit),
  KEY idx_lignes_produit_operation (id_produit, id_operation),
  CONSTRAINT fk_lignes_operation
    FOREIGN KEY (id_operation) REFERENCES operations (id_operation)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_lignes_produit
    FOREIGN KEY (id_produit) REFERENCES produits (id_produit)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_lignes_quantite CHECK (quantite_mouvement <> 0),
  CONSTRAINT chk_lignes_stock_avant CHECK (stock_avant >= 0),
  CONSTRAINT chk_lignes_stock_apres CHECK (stock_apres >= 0),
  CONSTRAINT chk_lignes_calcul CHECK (stock_apres = stock_avant + quantite_mouvement)
) ENGINE=InnoDB;

INSERT INTO roles (code)
VALUES ('RESPONSABLE'), ('UTILISATEUR')
ON DUPLICATE KEY UPDATE code = VALUES(code);

INSERT INTO services (nom)
VALUES ('Gestion des stocks'), ('Approvisionnement'), ('Entretien'), ('Accueil')
ON DUPLICATE KEY UPDATE nom = VALUES(nom);

INSERT INTO categories (nom)
VALUES ('Liquides'), ('Équipement'), ('Consommables'), ('Bureau')
ON DUPLICATE KEY UPDATE nom = VALUES(nom);

INSERT INTO unites (nom, autorise_decimales)
VALUES ('Pièce', 0), ('Kilogramme', 1), ('Litre', 1)
ON DUPLICATE KEY UPDATE autorise_decimales = VALUES(autorise_decimales);

DROP TRIGGER IF EXISTS trg_utilisateurs_service_bi;
DROP TRIGGER IF EXISTS trg_utilisateurs_service_bu;
DROP TRIGGER IF EXISTS trg_unites_responsable_bi;
DROP TRIGGER IF EXISTS trg_produits_stock_bi;
DROP TRIGGER IF EXISTS trg_produits_stock_bu;
DROP TRIGGER IF EXISTS trg_lignes_operation_bi;
DROP TRIGGER IF EXISTS trg_lignes_operation_ai;
DROP TRIGGER IF EXISTS trg_operations_bu;
DROP TRIGGER IF EXISTS trg_operations_bd;
DROP TRIGGER IF EXISTS trg_lignes_operation_bu;
DROP TRIGGER IF EXISTS trg_lignes_operation_bd;

DELIMITER $$

CREATE TRIGGER trg_utilisateurs_service_bi
BEFORE INSERT ON utilisateurs
FOR EACH ROW
BEGIN
  DECLARE v_role VARCHAR(20);

  SELECT code INTO v_role
  FROM roles
  WHERE id_role = NEW.id_role;

  IF v_role = 'UTILISATEUR' AND NEW.id_service IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Un utilisateur doit être affecté à un service.';
  END IF;
END$$

CREATE TRIGGER trg_utilisateurs_service_bu
BEFORE UPDATE ON utilisateurs
FOR EACH ROW
BEGIN
  DECLARE v_role VARCHAR(20);

  SELECT code INTO v_role
  FROM roles
  WHERE id_role = NEW.id_role;

  IF v_role = 'UTILISATEUR' AND NEW.id_service IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Un utilisateur doit être affecté à un service.';
  END IF;
END$$

CREATE TRIGGER trg_unites_responsable_bi
BEFORE INSERT ON unites
FOR EACH ROW
BEGIN
  DECLARE v_role VARCHAR(20);

  IF NEW.cree_par IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Seules les unités initiales peuvent être créées sans responsable.';
  END IF;

  SELECT r.code INTO v_role
  FROM utilisateurs AS u
  INNER JOIN roles AS r ON r.id_role = u.id_role
  WHERE u.id_utilisateur = NEW.cree_par
    AND u.actif = 1;

  IF v_role <> 'RESPONSABLE' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Seul le responsable peut ajouter une unité.';
  END IF;
END$$

CREATE TRIGGER trg_produits_stock_bi
BEFORE INSERT ON produits
FOR EACH ROW
BEGIN
  IF NEW.stock_actuel <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Le stock initial doit être enregistré par une opération d’entrée.';
  END IF;
END$$

CREATE TRIGGER trg_produits_stock_bu
BEFORE UPDATE ON produits
FOR EACH ROW
BEGIN
  IF NEW.stock_actuel <> OLD.stock_actuel
     AND COALESCE(@realstak_operation_tx, 0) <> 1 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Le stock ne peut être modifié que par une opération de stock.';
  END IF;
END$$

CREATE TRIGGER trg_lignes_operation_bi
BEFORE INSERT ON lignes_operation
FOR EACH ROW
BEGIN
  DECLARE v_stock_actuel DECIMAL(12,3);
  DECLARE v_autorise_decimales TINYINT;
  DECLARE v_type_operation VARCHAR(20);
  DECLARE v_motif TEXT;
  DECLARE v_service_operation SMALLINT UNSIGNED;
  DECLARE v_service_auteur SMALLINT UNSIGNED;
  DECLARE v_role_auteur VARCHAR(20);

  SELECT p.stock_actuel, u.autorise_decimales
    INTO v_stock_actuel, v_autorise_decimales
  FROM produits AS p
  INNER JOIN unites AS u ON u.id_unite = p.id_unite
  WHERE p.id_produit = NEW.id_produit
  FOR UPDATE;

  SELECT o.type_operation, o.motif, o.id_service, s.code, usr.id_service
    INTO v_type_operation, v_motif, v_service_operation, v_role_auteur, v_service_auteur
  FROM operations AS o
  INNER JOIN utilisateurs AS usr ON usr.id_utilisateur = o.id_auteur
  INNER JOIN roles AS s ON s.id_role = usr.id_role
  WHERE o.id_operation = NEW.id_operation;

  IF NEW.stock_avant <> v_stock_actuel THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Le stock avant opération ne correspond pas au stock actuel.';
  END IF;

  IF NEW.stock_apres <> NEW.stock_avant + NEW.quantite_mouvement
     OR NEW.stock_apres < 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'La quantité ou le stock après opération est invalide.';
  END IF;

  IF v_autorise_decimales = 0
     AND NEW.quantite_mouvement <> TRUNCATE(NEW.quantite_mouvement, 0) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Cette unité n’autorise pas les quantités décimales.';
  END IF;

  IF v_type_operation = 'ENTREE' AND NEW.quantite_mouvement <= 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Une entrée doit augmenter le stock.';
  END IF;

  IF v_type_operation = 'CONSOMMATION' AND NEW.quantite_mouvement >= 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Une consommation doit diminuer le stock.';
  END IF;

  IF v_type_operation = 'AJUSTEMENT'
     AND NEW.quantite_mouvement < 0
     AND (v_motif IS NULL OR CHAR_LENGTH(TRIM(v_motif)) = 0) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Un motif est obligatoire pour un ajustement négatif.';
  END IF;

  IF v_role_auteur = 'UTILISATEUR'
     AND (v_service_operation IS NULL OR v_service_operation <> v_service_auteur) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'L’utilisateur ne peut enregistrer une opération que pour son service.';
  END IF;

  IF v_role_auteur = 'UTILISATEUR' AND v_type_operation <> 'CONSOMMATION' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Seul le responsable peut enregistrer une entrée ou un ajustement.';
  END IF;
END$$

CREATE TRIGGER trg_lignes_operation_ai
AFTER INSERT ON lignes_operation
FOR EACH ROW
BEGIN
  UPDATE produits
  SET stock_actuel = NEW.stock_apres
  WHERE id_produit = NEW.id_produit;
END$$

CREATE TRIGGER trg_operations_bu
BEFORE UPDATE ON operations
FOR EACH ROW
BEGIN
  IF COALESCE(@realstak_operation_tx, 0) <> 1
     OR OLD.annulee_le IS NOT NULL
     OR OLD.annulee_par IS NOT NULL
     OR OLD.operation_annulation_id IS NOT NULL
     OR NEW.annulee_le IS NULL
     OR NEW.annulee_par IS NULL
     OR NEW.operation_annulation_id IS NULL
     OR NOT (
       NEW.id_operation <=> OLD.id_operation
       AND NEW.numero_operation <=> OLD.numero_operation
       AND NEW.type_operation <=> OLD.type_operation
       AND NEW.date_heure_operation <=> OLD.date_heure_operation
       AND NEW.id_auteur <=> OLD.id_auteur
       AND NEW.id_service <=> OLD.id_service
       AND NEW.motif <=> OLD.motif
       AND NEW.cree_le <=> OLD.cree_le
     ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Une opération enregistrée est immuable ; seules les annulations tracées sont autorisées.';
  END IF;
END$$

CREATE TRIGGER trg_operations_bd
BEFORE DELETE ON operations
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Une opération enregistrée ne peut pas être supprimée.';
END$$

CREATE TRIGGER trg_lignes_operation_bu
BEFORE UPDATE ON lignes_operation
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Une ligne d’opération enregistrée est immuable.';
END$$

CREATE TRIGGER trg_lignes_operation_bd
BEFORE DELETE ON lignes_operation
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Une ligne d’opération enregistrée ne peut pas être supprimée.';
END$$

DELIMITER ;
