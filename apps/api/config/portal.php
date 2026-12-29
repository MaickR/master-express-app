<?php

return [
    // Disco privado del QR y de los comprobantes. En producción será el almacén de archivos, no el disco del servidor.
    'disco' => env('ME_ARCHIVOS_DISCO', 'local'),

    // Días que un pedido conserva su precio.
    'dias_de_pedido' => 5,
];
