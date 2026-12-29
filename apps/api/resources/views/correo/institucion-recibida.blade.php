@extends('correo.base', ['titulo' => 'Recibimos tu solicitud'])

@section('contenido')
<p style="margin:0 0 12px;">Hola,</p>
<p style="margin:0 0 16px;">Recibimos la solicitud de <strong>{{ $razonSocial }}</strong>. Master Express la revisa y te responde por este mismo correo.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
    <tr>
        <td bgcolor="#16181D" style="background-color:#16181D;">
            <a href="{{ $url }}" style="display:inline-block;border:1px solid #16181D;padding:12px 18px;color:#FBFAF7;font-size:16px;line-height:22px;font-weight:bold;text-decoration:underline;">Ver cómo va mi solicitud</a>
        </td>
    </tr>
</table>
<p style="margin:0 0 12px;">Si el botón no funciona, usa el <a href="{{ $url }}" style="color:#8C602A;text-decoration:underline;">enlace directo</a>.</p>
<p style="margin:0;">Guarda este mensaje: con el enlace puedes consultar el estado cuando quieras, sin contraseña.</p>
@endsection
