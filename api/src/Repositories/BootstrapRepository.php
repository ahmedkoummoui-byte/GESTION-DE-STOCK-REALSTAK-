<?php
declare(strict_types=1);

function public_summary(PDO $pdo): array
{
    $row = $pdo->query(
        'SELECT COUNT(*) AS product_count,
                COALESCE(SUM(stock_actuel <= stock_minimum), 0) AS low_stock_count
         FROM produits WHERE actif = 1'
    )->fetch();
    return [
        'productCount' => (int) $row['product_count'],
        'lowStockCount' => (int) $row['low_stock_count'],
    ];
}

function bootstrap_data(PDO $pdo, ?array $user): array
{
    $categories = $pdo->query(
        'SELECT id_categorie AS id, nom AS name FROM categories WHERE actif = 1 ORDER BY nom'
    )->fetchAll();
    $units = $pdo->query(
        'SELECT id_unite AS id, nom AS name, autorise_decimales AS allowsDecimals
         FROM unites WHERE actif = 1 ORDER BY nom'
    )->fetchAll();
    $services = $pdo->query(
        'SELECT id_service AS id, nom AS name FROM services WHERE actif = 1 ORDER BY nom'
    )->fetchAll();

    if (!$user) {
        return [
            'products' => [],
            'movements' => [],
            'users' => [],
            'categories' => $categories,
            'units' => $units,
            'services' => $services,
        ];
    }

    $products = $pdo->query(
        'SELECT p.id_produit, p.reference, p.nom, p.stock_actuel, p.stock_minimum, p.emplacement, p.cree_le,
                c.nom AS categorie, u.nom AS unite
         FROM produits p
         INNER JOIN categories c ON c.id_categorie = p.id_categorie
         INNER JOIN unites u ON u.id_unite = p.id_unite
         WHERE p.actif = 1
         ORDER BY p.nom'
    )->fetchAll();
    $products = array_map(static function (array $row): array {
        return [
            'id' => (string) $row['id_produit'],
            'code' => $row['reference'],
            'name' => $row['nom'],
            'quantity' => (float) $row['stock_actuel'],
            'minimum' => (float) $row['stock_minimum'],
            'location' => $row['emplacement'] ?? '',
            'createdAt' => str_replace(' ', 'T', $row['cree_le']) . 'Z',
            'category' => $row['categorie'],
            'unit' => $row['unite'],
        ];
    }, $products);

    $where = '';
    $parameters = [];
    if ($user['role_code'] !== 'RESPONSABLE') {
        $where = 'WHERE o.id_service = :service_id';
        $parameters['service_id'] = $user['id_service'];
    }
    $movementQuery = $pdo->prepare(
        "SELECT o.id_operation, o.numero_operation, o.type_operation, o.date_heure_operation, o.motif,
                o.annulee_le, cancellation.numero_operation AS cancellation_number,
                cancelled_parent.numero_operation AS cancels_operation_number,
                l.numero_ligne, l.quantite_mouvement, l.stock_avant, l.stock_apres,
                p.id_produit, p.reference AS product_code, p.nom AS product_name,
                c.nom AS product_category, u.nom AS product_unit,
                usr.nom AS author_name, s.nom AS service_name
         FROM operations o
         INNER JOIN lignes_operation l ON l.id_operation = o.id_operation
         INNER JOIN produits p ON p.id_produit = l.id_produit
         INNER JOIN categories c ON c.id_categorie = p.id_categorie
         INNER JOIN unites u ON u.id_unite = p.id_unite
         INNER JOIN utilisateurs usr ON usr.id_utilisateur = o.id_auteur
         LEFT JOIN services s ON s.id_service = o.id_service
         LEFT JOIN operations cancellation ON cancellation.id_operation = o.operation_annulation_id
         LEFT JOIN operations cancelled_parent ON cancelled_parent.operation_annulation_id = o.id_operation
         $where
         ORDER BY o.date_heure_operation DESC, o.id_operation DESC, l.numero_ligne ASC"
    );
    $movementQuery->execute($parameters);
    $movements = array_map(static function (array $row): array {
        return [
            'id' => $row['numero_operation'],
            'line' => (int) $row['numero_ligne'],
            'type' => display_operation_type($row['type_operation']),
            'productId' => (string) $row['id_produit'],
            'productCode' => $row['product_code'],
            'productName' => $row['product_name'],
            'productCategory' => $row['product_category'],
            'productUnit' => $row['product_unit'],
            'quantity' => (float) $row['quantite_mouvement'],
            'before' => (float) $row['stock_avant'],
            'after' => (float) $row['stock_apres'],
            'service' => $row['service_name'] ?? '—',
            'user' => $row['author_name'],
            'date' => str_replace(' ', 'T', $row['date_heure_operation']) . 'Z',
            'reason' => $row['motif'],
            'cancelledAt' => $row['annulee_le'] !== null
                ? str_replace(' ', 'T', $row['annulee_le']) . 'Z'
                : null,
            'cancellationId' => $row['cancellation_number'],
            'cancelsOperationId' => $row['cancels_operation_number'],
        ];
    }, $movementQuery->fetchAll());

    $users = [];
    if ($user['role_code'] === 'RESPONSABLE') {
        $users = $pdo->query(
            'SELECT u.id_utilisateur, u.nom, u.email, u.actif, r.code AS role_code, s.nom AS service_nom
             FROM utilisateurs u
             INNER JOIN roles r ON r.id_role = u.id_role
             LEFT JOIN services s ON s.id_service = u.id_service
             ORDER BY u.nom'
        )->fetchAll();
        $users = array_map(static function (array $row): array {
            return [
                'id' => (string) $row['id_utilisateur'],
                'name' => $row['nom'],
                'email' => $row['email'],
                'role' => display_role($row['role_code']),
                'service' => $row['service_nom'] ?? '—',
                'active' => (bool) $row['actif'],
                'initials' => '',
            ];
        }, $users);
    }

    return compact('products', 'movements', 'users', 'categories', 'units', 'services');
}
