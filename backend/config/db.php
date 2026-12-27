<?php
date_default_timezone_set('Africa/Casablanca');
$pdo = new PDO('sqlite:' . __DIR__ . '/../database/fileflow.sqlite');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

$pdo->exec("CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, prefix TEXT NOT NULL, is_active INTEGER DEFAULT 1)");
$pdo->exec("CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY, service_id INTEGER NOT NULL, ticket_number TEXT NOT NULL,
    status TEXT DEFAULT 'waiting', counter_number INTEGER,
    created_at TEXT DEFAULT (datetime('now','localtime')), called_at TEXT)");
$pdo->exec("CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
    role TEXT NOT NULL, counter_number INTEGER)");
$pdo->exec("INSERT OR IGNORE INTO services (id, name, prefix) VALUES
    (1,'Accueil','A'), (2,'Caisse','B'), (3,'Réclamations','C'), (4,'Informations','D')");
