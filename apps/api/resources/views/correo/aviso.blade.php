@extends('correo.base', ['titulo' => $asunto])

@section('contenido')
<p style="margin:0 0 12px;">Hola,</p>
<p style="margin:0 0 16px;">{{ $parrafo }}</p>
@if ($datos !== [])
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
@foreach ($datos as $nombre => $valor)
    <tr>
        <td style="padding:4px 16px 4px 0;color:#5B5E66;font-size:14px;line-height:21px;vertical-align:top;">{{ $nombre }}</td>
        <td style="padding:4px 0;font-weight:bold;">{{ $valor }}</td>
    </tr>
@endforeach
</table>
@endif
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
    <tr>
        <td bgcolor="#16181D" style="background-color:#16181D;">
            <a href="{{ $url }}" style="display:inline-block;border:1px solid #16181D;padding:12px 18px;color:#FBFAF7;font-size:16px;line-height:22px;font-weight:bold;text-decoration:underline;">{{ $boton }}</a>
        </td>
    </tr>
</table>
<p style="margin:0;">{{ $cierre }}</p>
@endsection
