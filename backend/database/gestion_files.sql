-- ============================================================
-- Base de données : Attendo Médical (MySQL / MariaDB / phpMyAdmin)
-- ============================================================

CREATE DATABASE IF NOT EXISTS `attendo_medical`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `attendo_medical`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `announcements`;
DROP TABLE IF EXISTS `ticket_history`;
DROP TABLE IF EXISTS `tickets`;
DROP TABLE IF EXISTS `reservations`;
DROP TABLE IF EXISTS `desks`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `doctors`;
DROP TABLE IF EXISTS `services`;
DROP TABLE IF EXISTS `hourly_stats`;
DROP TABLE IF EXISTS `daily_stats`;
DROP TABLE IF EXISTS `sequences`;
DROP TABLE IF EXISTS `settings`;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE `settings` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  `clinic_name` VARCHAR(120) NOT NULL,
  `location` VARCHAR(120) NOT NULL,
  `avg_service_minutes` INT UNSIGNED NOT NULL DEFAULT 12,
  `opening_hours` VARCHAR(60) NOT NULL DEFAULT '08:00 - 18:00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `services` (
  `id` CHAR(1) NOT NULL PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `color` VARCHAR(16) NOT NULL,
  `description` VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `doctors` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `short_name` VARCHAR(60) NOT NULL,
  `service_id` CHAR(1) NOT NULL,
  `desk_number` INT UNSIGNED NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `speciality` VARCHAR(100) NOT NULL,
  CONSTRAINT `fk_doctors_service`
    FOREIGN KEY (`service_id`) REFERENCES `services` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `username` VARCHAR(60) NOT NULL UNIQUE,
  `password_hash` CHAR(64) NOT NULL,
  `role` ENUM('admin', 'agent', 'reception', 'visiteur') NOT NULL DEFAULT 'agent',
  `name` VARCHAR(120) NOT NULL,
  `initials` VARCHAR(8) NOT NULL,
  `doctor_id` VARCHAR(32) NULL,
  CONSTRAINT `fk_users_doctor`
    FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `desks` (
  `n` INT UNSIGNED NOT NULL PRIMARY KEY,
  `label` VARCHAR(60) NOT NULL,
  `doctor_id` VARCHAR(32) NULL,
  `agent` VARCHAR(60) NOT NULL DEFAULT '—',
  `service_id` CHAR(1) NOT NULL,
  `state` ENUM('on', 'pause', 'off') NOT NULL DEFAULT 'off',
  `ticket_id` VARCHAR(20) NULL,
  `ticket_patient` VARCHAR(120) NULL,
  `called_at` DATETIME NULL,
  CONSTRAINT `fk_desks_doctor`
    FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `fk_desks_service`
    FOREIGN KEY (`service_id`) REFERENCES `services` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `reservations` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `code` VARCHAR(20) NOT NULL UNIQUE,
  `patient_name` VARCHAR(120) NOT NULL,
  `phone` VARCHAR(30) NULL,
  `service_id` CHAR(1) NOT NULL,
  `doctor_id` VARCHAR(32) NULL,
  `rdv_date` DATE NOT NULL,
  `time_slot` VARCHAR(10) NOT NULL,
  `motif` VARCHAR(255) NOT NULL,
  `priority` ENUM('normal', 'prioritaire', 'urgent') NOT NULL DEFAULT 'normal',
  `status` ENUM('confirmed', 'checked_in', 'completed', 'cancelled') NOT NULL DEFAULT 'confirmed',
  `ticket_id` VARCHAR(20) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_rdv_slot` (`doctor_id`, `rdv_date`, `time_slot`),
  CONSTRAINT `fk_rdv_service`
    FOREIGN KEY (`service_id`) REFERENCES `services` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_rdv_doctor`
    FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `tickets` (
  `id` VARCHAR(20) NOT NULL PRIMARY KEY,
  `svc` CHAR(1) NOT NULL,
  `patient_name` VARCHAR(120) NOT NULL,
  `phone` VARCHAR(30) NULL,
  `motif` VARCHAR(255) NOT NULL,
  `priority` ENUM('normal', 'prioritaire', 'urgent') NOT NULL DEFAULT 'normal',
  `doctor_id` VARCHAR(32) NULL,
  `reservation_code` VARCHAR(20) NULL,
  `status` ENUM('waiting', 'called', 'served', 'absent') NOT NULL DEFAULT 'waiting',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `called_at` DATETIME NULL,
  `served_at` DATETIME NULL,
  `desk_number` INT UNSIGNED NULL,
  INDEX `idx_tickets_status` (`status`, `svc`),
  CONSTRAINT `fk_tickets_service`
    FOREIGN KEY (`svc`) REFERENCES `services` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_tickets_doctor`
    FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `ticket_history` (
  `seq_id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `ticket_id` VARCHAR(20) NOT NULL,
  `svc` CHAR(1) NOT NULL,
  `patient_name` VARCHAR(120) NOT NULL,
  `desk_number` INT UNSIGNED NULL,
  `doctor_name` VARCHAR(60) NOT NULL,
  `status` ENUM('served', 'absent') NOT NULL,
  `served_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `wait_minutes` INT UNSIGNED NOT NULL DEFAULT 0,
  `service_minutes` INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `announcements` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  `ticket_id` VARCHAR(20) NULL,
  `patient_name` VARCHAR(120) NULL,
  `desk_number` INT UNSIGNED NULL,
  `desk_label` VARCHAR(60) NULL,
  `doctor_name` VARCHAR(60) NULL,
  `service_id` CHAR(1) NULL,
  `announced_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `sequences` (
  `seq_key` VARCHAR(16) NOT NULL PRIMARY KEY,
  `current_val` INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `daily_stats` (
  `stat_date` DATE NOT NULL PRIMARY KEY,
  `served_today` INT UNSIGNED NOT NULL DEFAULT 0,
  `absent_today` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_service_minutes` INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `hourly_stats` (
  `hour_label` VARCHAR(8) NOT NULL PRIMARY KEY,
  `served_count` INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `settings` (`id`, `clinic_name`, `location`, `avg_service_minutes`, `opening_hours`) VALUES
(1, 'Cabinet Médical Attendo', 'Clinique Guéliz', 12, '08:00 - 18:00');

INSERT INTO `services` (`id`, `name`, `color`, `description`) VALUES
('G', 'File Générale', '#5B47F5', 'Accueil commun — premier médecin ou salle disponible'),
('A', 'Médecine Générale', '#4F46E5', 'Consultations générales, bilans, renouvellements'),
('B', 'Pédiatrie', '#1F9D6B', 'Suivi pédiatrique, vaccinations, urgences enfant'),
('C', 'Cardiologie', '#E09A2B', 'ECG, tension artérielle, suivi cardiaque'),
('D', 'Soins & Prélèvements', '#E5484D', 'Pansements, injections, bilans sanguins');

INSERT INTO `doctors` (`id`, `name`, `short_name`, `service_id`, `desk_number`, `active`, `speciality`) VALUES
('doc-1', 'Dr. Salma Benali', 'Dr. Salma B.', 'A', 1, 1, 'Médecin généraliste'),
('doc-2', 'Dr. Youssef El Amrani', 'Dr. Youssef E.', 'C', 2, 1, 'Cardiologue'),
('doc-3', 'Dr. Hind Mansouri', 'Dr. Hind M.', 'B', 3, 1, 'Pédiatre'),
('doc-4', 'Dr. Karim Alami', 'Dr. Karim A.', 'D', 4, 1, 'Médecin & Soins');

INSERT INTO `users` (`id`, `username`, `password_hash`, `role`, `name`, `initials`, `doctor_id`) VALUES
('u-admin', 'admin', SHA2('attendo-salt:admin123', 256), 'admin', 'Administrateur', 'AD', NULL),
('u-salma', 'dr.salma', SHA2('attendo-salt:doc123', 256), 'agent', 'Dr. Salma Benali', 'SB', 'doc-1'),
('u-youssef', 'dr.youssef', SHA2('attendo-salt:doc123', 256), 'agent', 'Dr. Youssef El Amrani', 'YE', 'doc-2'),
('u-hind', 'dr.hind', SHA2('attendo-salt:doc123', 256), 'agent', 'Dr. Hind Mansouri', 'HM', 'doc-3'),
('u-karim', 'dr.karim', SHA2('attendo-salt:doc123', 256), 'agent', 'Dr. Karim Alami', 'KA', 'doc-4'),
('u-accueil', 'accueil', SHA2('attendo-salt:accueil123', 256), 'reception', 'Agent d''Accueil', 'AC', NULL),
('u-visiteur', 'visiteur', SHA2('attendo-salt:visiteur123', 256), 'visiteur', 'Visiteur', 'VS', NULL);

INSERT INTO `desks` (`n`, `label`, `doctor_id`, `agent`, `service_id`, `state`, `ticket_id`, `ticket_patient`, `called_at`) VALUES
(1, 'Salle 1', 'doc-1', 'Dr. Salma B.', 'A', 'on', 'A042', 'Rachid T.', NOW() - INTERVAL 4 MINUTE),
(2, 'Salle 2', 'doc-2', 'Dr. Youssef E.', 'C', 'on', 'C008', 'Khadija M.', NOW() - INTERVAL 7 MINUTE),
(3, 'Salle 3', 'doc-3', 'Dr. Hind M.', 'B', 'pause', NULL, NULL, NULL),
(4, 'Salle 4', 'doc-4', 'Dr. Karim A.', 'D', 'on', 'D004', 'Samira L.', NOW() - INTERVAL 2 MINUTE),
(5, 'Salle 5', NULL, '—', 'A', 'off', NULL, NULL, NULL);

INSERT INTO `sequences` (`seq_key`, `current_val`) VALUES
('G', 0), ('A', 46), ('B', 20), ('C', 10), ('D', 5), ('rdv', 105);

INSERT INTO `tickets` (`id`, `svc`, `patient_name`, `phone`, `motif`, `priority`, `doctor_id`, `reservation_code`, `status`, `created_at`, `called_at`, `desk_number`) VALUES
('A042', 'A', 'Rachid T.', '0660-112233', 'Consultation en cours', 'normal', 'doc-1', NULL, 'called', NOW() - INTERVAL 15 MINUTE, NOW() - INTERVAL 4 MINUTE, 1),
('C008', 'C', 'Khadija M.', '0660-445566', 'Suivi cardiologie', 'normal', 'doc-2', NULL, 'called', NOW() - INTERVAL 19 MINUTE, NOW() - INTERVAL 7 MINUTE, 2),
('D004', 'D', 'Samira L.', '0660-778899', 'Soins infirmiers', 'normal', 'doc-4', NULL, 'called', NOW() - INTERVAL 10 MINUTE, NOW() - INTERVAL 2 MINUTE, 4),
('A043', 'A', 'Amine Rahmani', '0661-234510', 'Fièvre et consultation générale', 'prioritaire', 'doc-1', 'RDV-101', 'waiting', NOW() - INTERVAL 18 MINUTE, NULL, NULL),
('B018', 'B', 'Yasmine Kabbaj (Enfant)', '0662-881234', 'Contrôle pédiatrique & vaccin', 'normal', 'doc-3', 'RDV-102', 'waiting', NOW() - INTERVAL 14 MINUTE, NULL, NULL),
('A044', 'A', 'Omar Tazi', '0663-449012', 'Renouvellement ordonnance', 'normal', 'doc-1', NULL, 'waiting', NOW() - INTERVAL 11 MINUTE, NULL, NULL),
('C009', 'C', 'Zineb Lahlou', '0664-775521', 'Bilan tension et ECG', 'prioritaire', 'doc-2', 'RDV-103', 'waiting', NOW() - INTERVAL 9 MINUTE, NULL, NULL),
('D005', 'D', 'Reda Mansour', '0665-330099', 'Prise de sang à jeun', 'normal', 'doc-4', NULL, 'waiting', NOW() - INTERVAL 7 MINUTE, NULL, NULL),
('A045', 'A', 'Imane Sefrioui', '0666-912045', 'Douleurs articulaires', 'normal', NULL, NULL, 'waiting', NOW() - INTERVAL 5 MINUTE, NULL, NULL),
('B019', 'B', 'Hamza Berrada (Enfant)', '0667-102938', 'Toux persistante', 'urgent', 'doc-3', NULL, 'waiting', NOW() - INTERVAL 3 MINUTE, NULL, NULL),
('A046', 'A', 'Salwa Darif', '0668-554433', 'Certificat médical', 'normal', NULL, NULL, 'waiting', NOW() - INTERVAL 1 MINUTE, NULL, NULL);

INSERT INTO `reservations` (`id`, `code`, `patient_name`, `phone`, `service_id`, `doctor_id`, `rdv_date`, `time_slot`, `motif`, `priority`, `status`, `ticket_id`, `created_at`) VALUES
('r-101', 'RDV-101', 'Amine Rahmani', '0661-234510', 'A', 'doc-1', CURDATE(), '10:30', 'Fièvre et consultation générale', 'prioritaire', 'checked_in', 'A043', NOW() - INTERVAL 120 MINUTE),
('r-102', 'RDV-102', 'Yasmine Kabbaj (Enfant)', '0662-881234', 'B', 'doc-3', CURDATE(), '11:00', 'Contrôle pédiatrique & vaccin', 'normal', 'checked_in', 'B018', NOW() - INTERVAL 95 MINUTE),
('r-103', 'RDV-103', 'Zineb Lahlou', '0664-775521', 'C', 'doc-2', CURDATE(), '11:30', 'Bilan tension et ECG', 'prioritaire', 'checked_in', 'C009', NOW() - INTERVAL 80 MINUTE),
('r-104', 'RDV-104', 'Nadia Kadiri', '0669-221144', 'A', 'doc-1', CURDATE(), '14:00', 'Suivi diabète', 'normal', 'confirmed', NULL, NOW() - INTERVAL 60 MINUTE),
('r-105', 'RDV-105', 'Leila Hassani', '0670-998877', 'C', 'doc-2', CURDATE(), '14:30', 'Consultation cardiologie annuelle', 'normal', 'confirmed', NULL, NOW() - INTERVAL 45 MINUTE);

INSERT INTO `ticket_history` (`ticket_id`, `svc`, `patient_name`, `desk_number`, `doctor_name`, `status`, `served_at`, `wait_minutes`, `service_minutes`) VALUES
('A041', 'A', 'Mohamed Fassi', 1, 'Dr. Salma B.', 'served', NOW() - INTERVAL 15 MINUTE, 8, 11),
('C007', 'C', 'Fatima Zohra', 2, 'Dr. Youssef E.', 'served', NOW() - INTERVAL 22 MINUTE, 12, 15),
('D003', 'D', 'Mehdi Chraibi', 4, 'Dr. Karim A.', 'served', NOW() - INTERVAL 30 MINUTE, 5, 7);

INSERT INTO `announcements` (`id`, `ticket_id`, `patient_name`, `desk_number`, `desk_label`, `doctor_name`, `service_id`, `announced_at`) VALUES
(1, 'A042', 'Rachid T.', 1, 'Salle 1', 'Dr. Salma B.', 'A', NOW() - INTERVAL 4 MINUTE);

INSERT INTO `daily_stats` (`stat_date`, `served_today`, `absent_today`, `total_service_minutes`) VALUES
(CURDATE(), 42, 2, 504);

INSERT INTO `hourly_stats` (`hour_label`, `served_count`) VALUES
('8h', 4), ('9h', 8), ('10h', 11), ('11h', 9), ('12h', 4), ('13h', 2), ('14h', 3), ('15h', 1), ('16h', 0);
