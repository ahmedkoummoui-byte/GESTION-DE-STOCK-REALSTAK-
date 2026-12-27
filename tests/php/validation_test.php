<?php
declare(strict_types=1);

require_once __DIR__ . '/../../api/src/Support/ApiError.php';
require_once __DIR__ . '/../../api/src/Support/Validation.php';

function assert_same_value($expected, $actual, string $message): void
{
    if ($expected !== $actual) {
        throw new RuntimeException($message);
    }
}

assert_same_value(1250, milli_units('1.25', 'Quantité'), 'Decimal quantities must convert to milli-units.');
assert_same_value('2.500', decimal_string(2500), 'Milli-units must format with three decimal places.');

try {
    milli_units('-1', 'Quantité');
    throw new RuntimeException('Negative quantities must be rejected by the parser.');
} catch (ApiError $error) {
    assert_same_value(400, $error->status, 'Invalid quantity errors must use the API validation status.');
}

echo "PHP validation tests passed.\n";
