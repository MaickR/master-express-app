<?php

return [
    // * Número que atiende a las instituciones, con indicativo. Sin él, el portal no muestra el botón de WhatsApp.
    'whatsapp' => env('ME_WHATSAPP_INSTITUCIONES'),
    // * Adónde llegan los avisos de lo que espera decisión: registros, graduaciones nuevas, cambios de fecha y cancelaciones. Sin él, no se envían.
    'correo_avisos' => env('ME_CORREO_AVISOS_ADMIN'),
];
