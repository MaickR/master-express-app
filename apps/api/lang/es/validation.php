<?php

/*
 * Mensajes de validación en español. Cada pantalla escribe los suyos para lo que conoce; estos cubren lo demás,
 * sin nombrar el campo por dentro. Una regla que falte aquí sale del idioma de respaldo.
 */
$revisa = 'Revisa este dato.';
$falta = 'Falta este dato.';
$sobra = 'Este dato no corresponde aquí.';
$fecha = 'Elige una fecha válida.';
$numero = 'Escribe un número válido.';

return [
    'accepted' => 'Falta aceptar.', 'accepted_if' => 'Falta aceptar.', 'active_url' => 'Escribe un enlace válido.', 'url' => 'Escribe un enlace válido.',
    'after' => 'Elige una fecha posterior.', 'after_or_equal' => 'Elige una fecha posterior.', 'before' => 'Elige una fecha anterior.', 'before_or_equal' => 'Elige una fecha anterior.',
    'date' => $fecha, 'date_equals' => $fecha, 'date_format' => $fecha, 'timezone' => $revisa,
    'alpha' => 'Escribe solo letras.', 'alpha_dash' => 'Escribe solo letras, números y guiones.', 'alpha_num' => 'Escribe solo letras y números.', 'ascii' => $revisa,
    'any_of' => $revisa, 'array' => $revisa, 'array_keys' => $revisa, 'base64' => $revisa, 'boolean' => $revisa, 'can' => $revisa, 'contains' => $revisa, 'json' => $revisa, 'list' => $revisa,
    'between' => ['array' => 'Elige entre :min y :max.', 'file' => 'El archivo debe pesar entre :min y :max KB.', 'numeric' => 'Escribe un número entre :min y :max.', 'string' => 'Escribe entre :min y :max caracteres.'],
    'confirmed' => 'La confirmación no coincide.', 'current_password' => 'Esa no es tu contraseña.', 'same' => 'Los dos datos no coinciden.', 'different' => 'Los dos datos deben ser distintos.',
    'decimal' => $numero, 'numeric' => $numero, 'integer' => 'Escribe un número entero.', 'multiple_of' => $numero,
    'digits' => 'Escribe :digits dígitos.', 'digits_between' => 'Escribe entre :min y :max dígitos.', 'max_digits' => 'Escribe máximo :max dígitos.', 'min_digits' => 'Escribe mínimo :min dígitos.',
    'declined' => $revisa, 'declined_if' => $revisa, 'distinct' => 'Este dato está repetido.', 'unique' => 'Este dato ya está registrado.', 'exists' => 'No encontramos lo que elegiste. Elige otra vez.',
    'doesnt_contain' => $revisa, 'doesnt_end_with' => $revisa, 'doesnt_start_with' => $revisa, 'ends_with' => $revisa, 'starts_with' => $revisa,
    'email' => 'Escribe un correo electrónico válido.', 'encoding' => $revisa, 'enum' => 'Elige una de las opciones.', 'in' => 'Elige una de las opciones.', 'in_array' => $revisa, 'in_array_keys' => $revisa, 'not_in' => 'Elige una de las opciones.',
    'file' => 'Elige un archivo.', 'uploaded' => 'El archivo no llegó completo. Intenta otra vez.', 'image' => 'Usa una imagen JPG o PNG.', 'mimes' => 'Ese tipo de archivo no se acepta.', 'mimetypes' => 'Ese tipo de archivo no se acepta.',
    'extensions' => 'Ese tipo de archivo no se acepta.', 'dimensions' => 'La imagen es demasiado grande o demasiado pequeña.',
    'gt' => ['array' => 'Elige más de :value.', 'file' => 'El archivo debe pesar más de :value KB.', 'numeric' => 'Escribe un número mayor que :value.', 'string' => 'Escribe más de :value caracteres.'],
    'gte' => ['array' => 'Elige :value o más.', 'file' => 'El archivo debe pesar :value KB o más.', 'numeric' => 'Escribe :value o más.', 'string' => 'Escribe :value caracteres o más.'],
    'lt' => ['array' => 'Elige menos de :value.', 'file' => 'El archivo debe pesar menos de :value KB.', 'numeric' => 'Escribe un número menor que :value.', 'string' => 'Escribe menos de :value caracteres.'],
    'lte' => ['array' => 'Elige :value o menos.', 'file' => 'El archivo debe pesar :value KB o menos.', 'numeric' => 'Escribe :value o menos.', 'string' => 'Escribe :value caracteres o menos.'],
    'max' => ['array' => 'Elige máximo :max.', 'file' => 'El archivo puede pesar máximo :max KB.', 'numeric' => 'Escribe máximo :max.', 'string' => 'Escribe máximo :max caracteres.'],
    'min' => ['array' => 'Elige mínimo :min.', 'file' => 'El archivo debe pesar mínimo :min KB.', 'numeric' => 'Escribe mínimo :min.', 'string' => 'Escribe mínimo :min caracteres.'],
    'size' => ['array' => 'Elige :size.', 'file' => 'El archivo debe pesar :size KB.', 'numeric' => 'Escribe :size.', 'string' => 'Escribe :size caracteres.'],
    'hex_color' => $revisa, 'ip' => $revisa, 'ipv4' => $revisa, 'ipv6' => $revisa, 'mac_address' => $revisa, 'lowercase' => 'Escribe en minúsculas.', 'uppercase' => 'Escribe en mayúsculas.',
    'missing' => $sobra, 'missing_if' => $sobra, 'missing_unless' => $sobra, 'missing_with' => $sobra, 'missing_with_all' => $sobra,
    'prohibited' => $sobra, 'prohibited_if' => $sobra, 'prohibited_if_accepted' => $sobra, 'prohibited_if_declined' => $sobra, 'prohibited_unless' => $sobra, 'prohibits' => $sobra,
    'not_regex' => $revisa, 'regex' => $revisa, 'string' => $revisa, 'ulid' => $revisa, 'uuid' => $revisa,
    'password' => ['letters' => 'Incluye al menos una letra.', 'mixed' => 'Incluye mayúsculas y minúsculas.', 'numbers' => 'Incluye al menos un número.', 'symbols' => 'Incluye al menos un símbolo.',
        'uncompromised' => 'Esa contraseña apareció en una filtración. Elige otra.'],
    'filled' => $falta, 'present' => $falta, 'present_if' => $falta, 'present_unless' => $falta, 'present_with' => $falta, 'present_with_all' => $falta,
    'required' => $falta, 'required_array_keys' => $falta, 'required_if' => $falta, 'required_if_accepted' => $falta, 'required_if_declined' => $falta, 'required_unless' => $falta,
    'required_with' => $falta, 'required_with_all' => $falta, 'required_without' => $falta, 'required_without_all' => $falta,
    'custom' => [], 'attributes' => [],
];
