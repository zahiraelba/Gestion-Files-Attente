<?php
session_start();
require_once __DIR__ . '/../config/db.php';
$_SESSION['csrf'] ??= bin2hex(random_bytes(16));

if ($_SERVER['REQUEST_METHOD'] === 'POST' && !hash_equals($_SESSION['csrf'], $_POST['csrf'] ?? '')) {
    http_response_code(403);
    exit('Session expirée, actualisez la page.');
}

function e($v) { return htmlspecialchars((string) $v); }
function csrf() { return '<input type="hidden" name="csrf" value="' . $_SESSION['csrf'] . '">'; }
function go($page) { header("Location: $page"); exit; }

function requireRole($role) {
    if (($_SESSION['user']['role'] ?? '') !== $role) go('login.php');
    return $_SESSION['user'];
}
