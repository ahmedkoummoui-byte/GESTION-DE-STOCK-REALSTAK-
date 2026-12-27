<?php
declare(strict_types=1);

function active_unit_allows_decimals(PDO $pdo, int $unitId): ?bool
{
    $query = $pdo->prepare(
        'SELECT autorise_decimales FROM unites WHERE id_unite = :id AND actif = 1'
    );
    $query->execute(['id' => $unitId]);
    $result = $query->fetchColumn();
    return $result === false ? null : (bool) $result;
}

function create_or_find_category(PDO $pdo, string $name): int
{
    $query = $pdo->prepare(
        'INSERT INTO categories (nom, actif) VALUES (:name, 1)
         ON DUPLICATE KEY UPDATE id_categorie = LAST_INSERT_ID(id_categorie)'
    );
    $query->execute(['name' => $name]);
    return (int) $pdo->lastInsertId();
}

function insert_product_record(PDO $pdo, array $product): int
{
    $query = $pdo->prepare(
        'INSERT INTO produits
           (reference, id_categorie, id_unite, nom, stock_actuel, stock_minimum, emplacement, actif)
         VALUES (:reference, :category, :unit, :name, 0, :minimum, :location, 1)'
    );
    $query->execute([
        'reference' => $product['reference'],
        'category' => $product['categoryId'],
        'unit' => $product['unitId'],
        'name' => $product['name'],
        'minimum' => $product['minimum'],
        'location' => $product['location'],
    ]);
    return (int) $pdo->lastInsertId();
}

function find_unit_by_name(PDO $pdo, string $name): bool
{
    $query = $pdo->prepare('SELECT id_unite FROM unites WHERE nom = :name');
    $query->execute(['name' => $name]);
    return $query->fetchColumn() !== false;
}

function insert_unit_record(PDO $pdo, string $name, bool $allowsDecimals, int $creatorId): void
{
    $query = $pdo->prepare(
        'INSERT INTO unites (nom, autorise_decimales, actif, cree_par)
         VALUES (:name, :decimals, 1, :creator)'
    );
    $query->execute([
        'name' => $name,
        'decimals' => $allowsDecimals ? 1 : 0,
        'creator' => $creatorId,
    ]);
}

function archive_product_record(PDO $pdo, string $productId): void
{
    $query = $pdo->prepare(
        'UPDATE produits SET actif = 0
         WHERE id_produit = :id AND actif = 1 AND stock_actuel = 0'
    );
    $query->execute(['id' => $productId]);
    if ($query->rowCount() !== 1) {
        throw new ApiError('Le produit est introuvable ou son stock doit être ramené à zéro avant son archivage.', 409);
    }
}
