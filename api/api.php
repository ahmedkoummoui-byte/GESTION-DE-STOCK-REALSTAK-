<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/src/Support/ApiError.php';
require_once __DIR__ . '/src/Support/Http.php';
require_once __DIR__ . '/src/Support/Validation.php';
require_once __DIR__ . '/src/Support/Labels.php';
require_once __DIR__ . '/src/Repositories/UserRepository.php';
require_once __DIR__ . '/src/Repositories/ProductRepository.php';
require_once __DIR__ . '/src/Repositories/ServiceRepository.php';
require_once __DIR__ . '/src/Services/Authorization.php';
require_once __DIR__ . '/src/Services/AuthenticationService.php';
require_once __DIR__ . '/src/Repositories/BootstrapRepository.php';
require_once __DIR__ . '/src/Services/BootstrapService.php';
require_once __DIR__ . '/src/Repositories/OperationRepository.php';
require_once __DIR__ . '/src/Services/InventoryService.php';
require_once __DIR__ . '/src/Services/UserService.php';
require_once __DIR__ . '/src/Services/ServiceService.php';
require_once __DIR__ . '/src/Http/ApiRoutes.php';

try {
    if (!isset($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    handle_request();
} catch (ApiError $error) {
    respond(['ok' => false, 'error' => $error->getMessage()], $error->status);
} catch (PDOException $error) {
    error_log('Realstak database error: ' . $error->getMessage());
    $sqlState = (string) $error->getCode();
    if ($sqlState === '23000') {
        respond(['ok' => false, 'error' => 'Une valeur existe déjà ou une référence est invalide.'], 409);
    }
    respond(['ok' => false, 'error' => 'La base de données n’a pas pu traiter la demande. Vérifiez la configuration MySQL.'], 500);
} catch (Throwable $error) {
    error_log('Realstak API error: ' . $error->getMessage());
    respond(['ok' => false, 'error' => 'Une erreur serveur est survenue. Consultez le journal PHP.'], 500);
}
