export default function PrivacyPolicy() {
  return (
    <div className="panel" style={{ maxWidth: 800, margin: '0 auto', lineHeight: '1.6' }}>
      <h1 className="page-title" style={{ marginBottom: 20 }}>🛡️ Política de Privacidad</h1>
      <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', marginBottom: 24 }}>Última actualización: 6 de julio de 2026</p>
      
      <p>En <b>Refugio Arocha</b> nos comprometemos a proteger la privacidad de los damnificados, colaboradores y usuarios de la plataforma. Esta política describe qué información recopilamos, cómo la utilizamos y los derechos que tienes sobre tus datos personales.</p>

      <h3 style={{ marginTop: 24, marginBottom: 10, color: 'var(--accent)' }}>1. Información que recopilamos</h3>
      
      <h4 style={{ marginTop: 14, marginBottom: 6 }}>1.1 Datos de acceso y cuenta</h4>
      <p>Al registrarte o iniciar sesión mediante correo electrónico o Google OAuth, recopilamos:</p>
      <ul>
        <li>Dirección de correo electrónico</li>
        <li>Nombre del usuario</li>
        <li>Identificador único de usuario</li>
        <li>Rol asignado (Administrador, Colaborador, Regular)</li>
      </ul>

      <h4 style={{ marginTop: 14, marginBottom: 6 }}>1.2 Datos del censo de damnificados</h4>
      <p>Al registrar o editar personas en el censo, almacenamos la información que ingresas voluntariamente:</p>
      <ul>
        <li>Nombre completo, Cédula (C.I.), edad y sexo.</li>
        <li>Afectación médica y medicación específica (para la gestión de alertas de salud).</li>
        <li>Parroquia, municipio y estado de procedencia.</li>
        <li>Escolaridad de los menores de edad.</li>
        <li>Foto de perfil del refugiado y foto de su cédula (C.I.).</li>
        <li>Pases de salida de menores (nombre del menor, adulto autorizado, destino, hora de regreso).</li>
      </ul>

      <h4 style={{ marginTop: 14, marginBottom: 6 }}>1.3 Datos de inventario y requerimientos</h4>
      <p>Almacenamos los datos necesarios para el control logístico del refugio:</p>
      <ul>
        <li>Insumos registrados, existencias, metas y costos unitarios.</li>
        <li>Movimientos de almacén (tipo de movimiento, cantidad, concepto, registrado por y fecha).</li>
        <li>Requerimientos de insumos y estatus de adquisición.</li>
      </ul>

      <h4 style={{ marginTop: 14, marginBottom: 6 }}>1.4 Datos de transacciones financieras</h4>
      <p>Para la rendición de cuentas, registramos:</p>
      <ul>
        <li>Ingresos y egresos detallados de la caja chica (billetera) del refugio (fecha, concepto, categoría, monto, moneda).</li>
      </ul>

      <h4 style={{ marginTop: 14, marginBottom: 6 }}>1.5 Datos técnicos y preferencias</h4>
      <p>Tu preferencia de tema (claro/oscuro) se almacena únicamente en tu navegador (localStorage) y no se envía a nuestros servidores.</p>

      <h3 style={{ marginTop: 24, marginBottom: 10, color: 'var(--accent)' }}>2. Cómo utilizamos tu información</h3>
      <ul>
        <li>Autenticar tu cuenta y gestionar el acceso a funcionalidades de la plataforma.</li>
        <li>Gestionar el censo del refugio y verificar la presencia de las personas.</li>
        <li>Coordinar alertas médicas y registrar la toma diaria de medicamentos de los damnificados.</li>
        <li>Controlar la seguridad de los menores de edad mediante pases de salida.</li>
        <li>Administrar el almacén de insumos, planificar el menú de alimentos y generar solicitudes de suministros.</li>
        <li>Rendir cuentas de los movimientos de caja y emitir reportes de auditoría para donantes u ONGs colaboradoras.</li>
      </ul>

      <h3 style={{ marginTop: 24, marginBottom: 10, color: 'var(--accent)' }}>3. Servicios de terceros</h3>
      <p>Utilizamos los siguientes servicios externos:</p>
      <ul>
        <li><b>PocketBase:</b> Base de datos y autenticación segura para la sincronización en la nube.</li>
        <li><b>CNE (Consulta de Cédula):</b> Servicio externo para verificar el nombre de los ciudadanos registrados a partir de su cédula de identidad.</li>
        <li><b>RedAyuda / Hospitales de Venezuela:</b> Servicio externo para búsqueda de personas desaparecidas o localizadas en centros de salud.</li>
        <li><b>Vercel:</b> Alojamiento de la aplicación.</li>
      </ul>

      <h3 style={{ marginTop: 24, marginBottom: 10, color: 'var(--accent)' }}>4. Almacenamiento y seguridad</h3>
      <p>Tus datos se almacenan en servidores seguros con cifrado HTTPS. El acceso al sistema está estrictamente restringido según el rol asignado (Administrador, Colaborador, Regular).</p>

      <h3 style={{ marginTop: 24, marginBottom: 10, color: 'var(--accent)' }}>5. Tus derechos</h3>
      <p>Tienes derecho a acceder, corregir o solicitar la eliminación de los datos personales almacenados en la plataforma (por ejemplo, dar de baja o egresar a un refugiado). Para cualquier solicitud o duda, puedes contactar al administrador del Refugio Arocha o escribirnos por WhatsApp.</p>

      <h3 style={{ marginTop: 24, marginBottom: 10, color: 'var(--accent)' }}>6. Cambios a esta política</h3>
      <p>Podemos actualizar esta política periódicamente. Publicaremos cualquier cambio en esta página con la fecha de actualización correspondiente.</p>

      <h3 style={{ marginTop: 24, marginBottom: 10, color: 'var(--accent)' }}>7. Aviso de privacidad humanitaria</h3>
      <p style={{ fontStyle: 'italic' }}>Refugio Arocha es una plataforma privada de gestión humanitaria y de coordinación interna. Los datos ingresados en el sistema son de carácter privado y confidencial, regulados bajo la política de privacidad aplicable a damnificados, personal colaborador y entes gubernamentales o de apoyo.</p>
    </div>
  );
}
