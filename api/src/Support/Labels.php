<?php
declare(strict_types=1);

function display_role(string $code): string
{
    return $code === 'RESPONSABLE' ? 'Administratrice' : 'Utilisateur';
}

function display_operation_type(string $type): string
{
    return [
        'ENTREE' => 'Entrée',
        'CONSOMMATION' => 'Consommation',
        'AJUSTEMENT' => 'Ajustement',
    ][$type] ?? $type;
}
