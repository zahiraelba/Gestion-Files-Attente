<?php
require_once __DIR__ . '/../backend/includes/auth.php';
requireRole('admin');
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    $name = trim($_POST['name'] ?? '');
    if ($action === 'agent') {
        try {
            if ($name === '' || strlen($_POST['password'] ?? '') < 6 || (int) $_POST['counter'] < 1) {
                $error = 'Vérifiez le nom, le guichet et le mot de passe (6 caractères au minimum).';
            } else {
                $pdo->prepare("INSERT INTO users (username, password, role, counter_number) VALUES (?, ?, 'agent', ?)")
                    ->execute([$name, password_hash($_POST['password'], PASSWORD_DEFAULT), (int) $_POST['counter']]);
                go('admin.php');
            }
        } catch (PDOException $ex) {
            $error = 'Ce nom existe déjà.';
        }
    } elseif ($action === 'service' && $name !== '' && trim($_POST['prefix']) !== '') {
        $pdo->prepare("INSERT INTO services (name, prefix) VALUES (?, ?)")
            ->execute([$name, strtoupper(trim($_POST['prefix']))]);
        go('admin.php');
    } elseif ($action === 'toggle') {
        $pdo->prepare("UPDATE services SET is_active = 1 - is_active WHERE id = ?")->execute([(int) $_POST['id']]);
        go('admin.php');
    }
}

$stats = $pdo->query("SELECT s.id, s.name, s.is_active, COUNT(t.id) AS total,
    COALESCE(SUM(t.status = 'waiting'), 0) AS waiting, COALESCE(SUM(t.status = 'done'), 0) AS done
    FROM services s LEFT JOIN tickets t ON t.service_id = s.id AND date(t.created_at) = date('now','localtime')
    GROUP BY s.id")->fetchAll();
$agents = $pdo->query("SELECT username, counter_number FROM users WHERE role = 'agent'")->fetchAll();
?>
<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Administration - FileFlow</title><link rel="stylesheet" href="css/app.css"></head><body>
<header><strong>Administration</strong><a href="logout.php">Se déconnecter</a></header>
<main><p class="msg"><?= e($error) ?></p>
<section><h2>Services et statistiques du jour</h2><table>
<tr><th>Service</th><th>Tickets</th><th>En attente</th><th>Terminés</th><th></th></tr>
<?php foreach ($stats as $s): ?>
<tr><td><?= e($s['name']) ?></td><td><?= $s['total'] ?></td><td><?= $s['waiting'] ?></td><td><?= $s['done'] ?></td>
<td><form method="post"><?= csrf() ?><input type="hidden" name="id" value="<?= $s['id'] ?>">
<button name="action" value="toggle"><?= $s['is_active'] ? 'Désactiver' : 'Activer' ?></button></form></td></tr>
<?php endforeach; ?>
</table>
<form method="post"><?= csrf() ?><input name="name" placeholder="Nouveau service" required>
<input name="prefix" placeholder="Lettre (ex. E)" maxlength="2" required>
<button name="action" value="service">Ajouter le service</button></form></section>
<section><h2>Agents</h2><table>
<?php foreach ($agents as $a): ?><tr><td><?= e($a['username']) ?></td><td>Guichet <?= $a['counter_number'] ?></td></tr><?php endforeach; ?>
</table>
<form method="post"><?= csrf() ?><input name="name" placeholder="Nom de l’agent" required>
<input name="password" type="password" placeholder="Mot de passe" required>
<input name="counter" type="number" min="1" placeholder="Guichet" required>
<button name="action" value="agent">Ajouter l’agent</button></form></section>
</main></body></html>
