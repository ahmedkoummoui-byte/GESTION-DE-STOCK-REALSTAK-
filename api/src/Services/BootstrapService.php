<?php
declare(strict_types=1);

function send_bootstrap(PDO $pdo): void
{
    $user = logged_in_user($pdo);
    $setupQuery = $pdo->query(
        "SELECT COUNT(*) FROM utilisateurs u
         INNER JOIN roles r ON r.id_role = u.id_role
         WHERE r.code = 'RESPONSABLE'"
    );
    if (!isset($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    respond([
        'ok' => true,
        'user' => $user ? [
            'id' => (string) $user['id_utilisateur'],
            'name' => $user['nom'],
            'email' => $user['email'],
            'role' => display_role($user['role_code']),
            'service' => $user['service_nom'] ?? '',
            'initials' => '',
        ] : null,
        'setupRequired' => (int) $setupQuery->fetchColumn() === 0,
        'summary' => public_summary($pdo),
        'data' => bootstrap_data($pdo, $user),
    ]);
}
