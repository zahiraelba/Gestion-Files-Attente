<?php
require_once __DIR__ . '/../backend/includes/auth.php';
$setup = !$pdo->query("SELECT COUNT(*) FROM users")->fetchColumn();
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $name = trim($_POST['username'] ?? '');
    $pass = $_POST['password'] ?? '';
    if ($setup) {
        if ($name === '' || strlen($pass) < 6) {
            $error = 'Nom obligatoire et mot de passe de 6 caractères au minimum.';
        } else {
            $pdo->prepare("INSERT INTO users (username, password, role) VALUES (?, ?, 'admin')")
                ->execute([$name, password_hash($pass, PASSWORD_DEFAULT)]);
            go('login.php');
        }
    } else {
        $q = $pdo->prepare("SELECT * FROM users WHERE username = ?");
        $q->execute([$name]);
        $u = $q->fetch();
        if ($u && password_verify($pass, $u['password'])) {
            session_regenerate_id(true);
            $_SESSION['user'] = $u;
            go($u['role'] === 'admin' ? 'admin.php' : 'agent.php');
        }
        $error = 'Nom ou mot de passe incorrect.';
    }
}
?>
<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connexion - FileFlow</title><link rel="stylesheet" href="css/app.css"></head><body>
<header><strong>FileFlow</strong></header>
<main><section>
<h2><?= $setup ? 'Créer le compte administrateur' : 'Connexion' ?></h2>
<p class="msg"><?= e($error) ?></p>
<form method="post"><?= csrf() ?>
<input name="username" placeholder="Nom d’utilisateur" required>
<input name="password" type="password" placeholder="Mot de passe" required>
<button><?= $setup ? 'Créer le compte' : 'Se connecter' ?></button>
</form></section></main></body></html>
