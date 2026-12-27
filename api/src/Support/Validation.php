<?php
declare(strict_types=1);

function field_text(array $input, string $key, int $maximum, bool $required = true): string
{
    $value = trim((string) ($input[$key] ?? ''));
    if ($required && $value === '') {
        throw new ApiError('Un champ obligatoire est manquant.');
    }
    if (mb_strlen($value) > $maximum) {
        throw new ApiError('Un champ dépasse la longueur autorisée.');
    }
    return $value;
}

function milli_units($value, string $label): int
{
    $value = trim((string) $value);
    if (!preg_match('/^\d{1,9}(?:\.\d{1,3})?$/', $value)) {
        throw new ApiError($label . ' doit être un nombre positif avec au plus trois décimales.');
    }
    $parts = explode('.', $value, 2);
    $fraction = str_pad($parts[1] ?? '', 3, '0');
    return ((int) $parts[0] * 1000) + (int) $fraction;
}

function decimal_string(int $milli): string
{
    $whole = intdiv($milli, 1000);
    $fraction = $milli % 1000;
    return sprintf('%d.%03d', $whole, $fraction);
}
