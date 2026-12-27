USE realstak_stock;

ALTER TABLE operations
  ADD COLUMN annulee_le DATETIME(3) NULL AFTER motif,
  ADD COLUMN annulee_par BIGINT UNSIGNED NULL AFTER annulee_le,
  ADD COLUMN operation_annulation_id BIGINT UNSIGNED NULL AFTER annulee_par,
  ADD UNIQUE KEY uq_operations_annulation (operation_annulation_id),
  ADD KEY idx_operations_annulee_par (annulee_par),
  ADD CONSTRAINT fk_operations_annulee_par
    FOREIGN KEY (annulee_par) REFERENCES utilisateurs (id_utilisateur)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT fk_operations_annulation
    FOREIGN KEY (operation_annulation_id) REFERENCES operations (id_operation)
    ON UPDATE RESTRICT ON DELETE RESTRICT;

DROP TRIGGER IF EXISTS trg_operations_bu;

DELIMITER $$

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

DELIMITER ;
