<?php

return [
    // Disco privado del QR, los comprobantes y las fotos: «local» (una carpeta de este equipo) o «r2» (Cloudflare R2).
    'disco' => env('ME_ARCHIVOS_DISCO', 'local'),

    // Días que un pedido conserva su precio.
    'dias_de_pedido' => 5,
];
