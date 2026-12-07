(function (global) {
  'use strict';

  const ND_MODULES_C1 = [
    {
      id: 'c1_m1',
      title: 'Curso 1 · Módulo 1 · Introducción a la Ciberseguridad',
      desc: 'Cubo McCumber, valor de los datos, tipos de sombreros, brechas reales y ciberguerra.',
      activities: [
        { id: 'c1_m1_mccumber', title: 'Arquitecto del Cubo McCumber', tag: 'Cubo 3D', tagClass: '', est: '5 min', url: '/actividad.html?id=c1_m1_mccumber' },
        { id: 'c1_m1_datos', title: '¿Quién Quiere tus Datos?', tag: 'Radar', tagClass: '', est: '4 min', url: '/actividad.html?id=c1_m1_datos' },
        { id: 'c1_m1_sombreros', title: '¿De Qué Color es mi Sombrero?', tag: 'Perfiles', tagClass: '', est: '4 min', url: '/actividad.html?id=c1_m1_sombreros' },
        { id: 'c1_m1_stuxnet', title: 'Brechas Reales y Guerra Cibernética', tag: 'Misión', tagClass: 'tag-hard', est: '5 min', url: '/actividad.html?id=c1_m1_stuxnet' },
      ],
    },
    {
      id: 'c1_m2',
      title: 'Curso 1 · Módulo 2 · Ataques, Conceptos y Técnicas',
      desc: 'Malware, ataques a contraseñas, Spectre/Meltdown, SynFUL Knock, botnets y criptojacking.',
      activities: [
        { id: 'c1_m2_clinica', title: 'Clínica de Síntomas de Malware', tag: 'Diagnóstico', tagClass: '', est: '5 min', url: '/actividad.html?id=c1_m2_clinica' },
        { id: 'c1_m2_crack', title: 'Ataques de Contraseña y Craqueo', tag: 'Laboratorio', tagClass: '', est: '5 min', url: '/actividad.html?id=c1_m2_crack' },
        { id: 'c1_m2_hwsw', title: 'Vulnerabilidades HW vs SW (Spectre & SynFUL)', tag: 'Radar', tagClass: 'tag-hard', est: '5 min', url: '/actividad.html?id=c1_m2_hwsw' },
        { id: 'c1_m2_botnet', title: 'Botnet & Criptojacking Defense', tag: 'Defensa', tagClass: '', est: '4 min', url: '/actividad.html?id=c1_m2_botnet' },
      ],
    },
    {
      id: 'c1_m3',
      title: 'Curso 1 · Módulo 3 · Protegiendo sus Datos y su Privacidad',
      desc: 'Frases de contraseña NIST, phishing, OAuth, términos de servicio, EFS, respaldos y borrado.',
      activities: [
        { id: 'c1_m3_nist', title: 'Forja de Contraseñas NIST', tag: 'Validador', tagClass: '', est: '5 min', url: '/actividad.html?id=c1_m3_nist' },
        { id: 'c1_m3_lupa', title: 'Lupa: Phishing, OAuth y Términos', tag: 'Inspector', tagClass: '', est: '5 min', url: '/actividad.html?id=c1_m3_lupa' },
        { id: 'c1_m3_custodia', title: 'EFS, Respaldos y Borrado Seguro', tag: 'Flujo', tagClass: '', est: '4 min', url: '/actividad.html?id=c1_m3_custodia' },
      ],
    },
    {
      id: 'c1_m4',
      title: 'Curso 1 · Módulo 4 · Protegiendo a la Organización',
      desc: 'Firewalls, IDS/IPS, honeypots, pentest en 5 pasos, NetFlow, DLP, Cisco CSIRT y riesgos.',
      activities: [
        { id: 'c1_m4_topologia', title: 'Mapa de Firewalls, IDS/IPS y Honeypot', tag: 'Topología', tagClass: '', est: '5 min', url: '/actividad.html?id=c1_m4_topologia' },
        { id: 'c1_m4_pentest', title: 'Pentest 5 Pasos, NetFlow y DLP', tag: 'Secuencia', tagClass: '', est: '5 min', url: '/actividad.html?id=c1_m4_pentest' },
        { id: 'c1_m4_csirt', title: 'Sala de Crisis: Cisco CSIRT y Riesgos', tag: 'Crisis', tagClass: 'tag-hard', est: '6 min', url: '/actividad.html?id=c1_m4_csirt' },
      ],
    },
    {
      id: 'c1_m5',
      title: 'Curso 1 · Módulo 5 · ¿Su Futuro Estará en la Ciberseguridad?',
      desc: 'Ética profesional, caso @Apollo, mapa CyberSeek, certificaciones y reto global M1–M5.',
      activities: [
        { id: 'c1_m5_etica', title: 'Brújula Ética y Caso @Apollo', tag: 'Dilemas', tagClass: '', est: '4 min', url: '/actividad.html?id=c1_m5_etica' },
        { id: 'c1_m5_cyberseek', title: 'Mapa CyberSeek y Certificaciones', tag: 'Trayectoria', tagClass: '', est: '4 min', url: '/actividad.html?id=c1_m5_cyberseek' },
        { id: 'c1_m5_reto', title: 'Escudo Global Curso 1 (M1–M5)', tag: 'Reto Final', tagClass: 'tag-super', est: '6 min', url: '/actividad.html?id=c1_m5_reto' },
      ],
    },
  ];

  const C1_ACTIVITIES = {
    // =========================================================================
    // MÓDULO 1 · INTRODUCCIÓN A LA CIBERSEGURIDAD
    // =========================================================================
    c1_m1_mccumber: {
      id: 'c1_m1_mccumber',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 1 · Introducción a la Ciberseguridad',
      title: 'Arquitecto del Cubo McCumber',
      tag: 'Cubo 3D · 6 casos',
      engine: 'mccumber',
      hudLabel: 'Coordenada',
      timeLimitSec: 300,
      intro: 'Configura las 3 dimensiones del Cubo McCumber (Principio CIA, Estado de los datos y Contramedida) para blindar cada escenario.',
      cases: [
        {
          title: 'Caso 1 · Base de datos clínica sin cifrar en el servidor',
          prompt: 'Un hospital guarda historiales médicos en un disco duro local sin cifrado. Quieres evitar que alguien que robe el disco pueda leer los expedientes mediante cifrado AES-256 en el almacenamiento.',
          expected: { goal: 'C', state: 'S', measure: 'T' },
          explanation: 'Proteger los datos contra lectura no autorizada es Confidencialidad; al estar en disco se encuentran en Almacenamiento (En reposo) y el cifrado AES es una medida de Tecnología.'
        },
        {
          title: 'Caso 2 · Firmas digitales para órdenes de pago en tránsito',
          prompt: 'Un banco envía instrucciones de transferencia entre sucursales y detecta riesgo de alteración en el camino. Implementa TLS mutuo y firmas HMAC para asegurar que ningún monto sea modificado durante el envío.',
          expected: { goal: 'I', state: 'T', measure: 'T' },
          explanation: 'Evitar alteraciones no autorizadas protege la Integridad; mientras viajan por la red están en Transmisión y TLS/HMAC son controles de Tecnología.'
        },
        {
          title: 'Caso 3 · Capacitación contra ransomware para personal médico',
          prompt: 'Para que los sistemas de urgencias sigan operando sin caídas, el hospital entrena a médicos y recepcionistas a identificar correos con macros maliciosas antes de abrirlos.',
          expected: { goal: 'A', state: 'P', measure: 'H' },
          explanation: 'Mantener el sistema operando ante ransomware protege la Disponibilidad; cuando el usuario interactúa con un archivo abierto ocurre Procesamiento, y el entrenamiento corresponde a Educación y Concienciación (Factor humano).'
        },
        {
          title: 'Caso 4 · Política corporativa de escritorio limpio y bóveda',
          prompt: 'La dirección publica una norma obligatoria que exige guardar contratos confidenciales impresos y USB cifrados bajo llave al terminar la jornada laboral.',
          expected: { goal: 'C', state: 'S', measure: 'P' },
          explanation: 'Restringir el acceso visual a documentos resguarda la Confidencialidad; al quedar guardados están en Almacenamiento, y las normas obligatorias son Políticas y Prácticas.'
        },
        {
          title: 'Caso 5 · Redundancia y enlaces de respaldo en tiempo real',
          prompt: 'Una tienda en línea contrata un segundo enlace de fibra ISP y balanceadores en alta disponibilidad para que el carrito de compras nunca quede fuera de servicio mientras atiende peticiones.',
          expected: { goal: 'A', state: 'T', measure: 'T' },
          explanation: 'Evitar interrupciones del servicio corresponde a Disponibilidad; los enlaces de red mueven datos en Transmisión usando infraestructura de Tecnología.'
        },
        {
          title: 'Caso 6 · Procedimiento de doble verificación en nómina',
          prompt: 'Para evitar errores o manipulaciones durante el cálculo mensual de sueldos en el ERP, el reglamento interno obliga a que un segundo supervisor valide los montos antes de timbrar.',
          expected: { goal: 'I', state: 'P', measure: 'P' },
          explanation: 'Evitar alteraciones durante la ejecución protege la Integridad; el cálculo activo en el ERP es Procesamiento, y la regla de doble validación pertenece a Políticas y Prácticas.'
        }
      ]
    },

    c1_m1_datos: {
      id: 'c1_m1_datos',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 1 · Introducción a la Ciberseguridad',
      title: '¿Quién Quiere tus Datos?',
      tag: 'Radar · 6 escenarios',
      engine: 'scenarios',
      hudLabel: 'Radar',
      timeLimitSec: 240,
      intro: 'Identifica el valor real de los datos personales, corporativos y biométricos, y por qué distintos actores buscan obtenerlos.',
      items: [
        {
          topic: 'Identidad digital vs. identidad fuera de línea',
          prompt: 'Subes fotos de tus vacaciones en tiempo real, publicas tu fecha de cumpleaños y mantienes tu perfil abierto. ¿Qué riesgo principal introduces respecto a tu identidad?',
          options: [
            'Facilitas ingeniería social, robo de identidad y respuestas a preguntas de recuperación con datos reales de tu huella digital',
            'Tu proveedor de Internet reduce automáticamente la velocidad de tu plan móvil',
            'Se borran los archivos locales de tu teléfono al cerrar la aplicación',
            'Tu router Wi-Fi cambia de dirección MAC cada cinco minutos'
          ],
          answer: 0,
          explanation: 'Tu identidad en línea agrega datos públicos que atacantes correlacionan para suplantarte, adivinar claves de recuperación o saber cuándo no estás en casa.'
        },
        {
          topic: 'Interés de organizaciones legítimas vs. atacantes',
          prompt: 'Una app gratuita de linterna solicita permisos de contactos, micrófono y ubicación precisa en segundo plano. ¿Por qué modelos de negocio gratuitos piden tantos datos?',
          options: [
            'Para perfilar hábitos de consumo y monetizar datos con anunciantes o intermediarios (data brokers)',
            'Porque el LED de la cámara necesita coordenadas GPS para encender',
            'Para proteger la batería del dispositivo contra sobrecalentamiento',
            'Porque el sistema operativo prohíbe apps sin acceso a contactos'
          ],
          answer: 0,
          explanation: 'Muchas aplicaciones recopilan telemetría comercial mucho más allá de su función básica para perfilamiento publicitario o venta a terceros.'
        },
        {
          topic: 'Valor de registros médicos y financieros (PII/PHI)',
          prompt: 'En mercados clandestinos, un expediente médico completo suele cotizarse más caro que un número de tarjeta de crédito aislado. ¿Por qué?',
          options: [
            'Porque contiene datos permanentes (CURP, historial clínico, dirección, seguros) que no pueden cancelarse ni reemitirse como un plástico bancario',
            'Porque los hospitales siempre pagan las recompensas en efectivo el mismo día',
            'Porque las tarjetas bancarias no tienen fecha de vencimiento',
            'Porque los expedientes médicos incluyen contraseñas de Wi-Fi doméstico'
          ],
          answer: 0,
          explanation: 'Una tarjeta se bloquea en minutos; en cambio, tus datos de identidad civil y salud son permanentes y permiten fraudes médicos, fiscales y apertura de créditos.'
        },
        {
          topic: 'Datos organizacionales y propiedad intelectual',
          prompt: 'Un competidor contrata espionaje digital para robar planos de diseño industrial y listas de licitación de una empresa manufacturera. ¿Qué tipo de dato está comprometiendo?',
          options: [
            'Datos corporativos confidenciales y propiedad intelectual que sostienen la ventaja competitiva',
            'Datos públicos obligatorios del aviso de privacidad web',
            'Registros de caché DNS del navegador de cafetería',
            'Metadatos de fuentes tipográficas gratuitas'
          ],
          answer: 0,
          explanation: 'Además de los datos personales de clientes, las organizaciones protegen secretos comerciales, patentes, finanzas y código fuente.'
        },
        {
          topic: 'Dispositivos IoT en el hogar inteligente',
          prompt: 'Instalas cámaras Wi-Fi económicas con la contraseña de fábrica y firmware sin actualizar para vigilar tu sala. ¿Qué dato o recurso expones primero?',
          options: [
            'Acceso directo al video de tu hogar y un punto de entrada interno hacia el resto de tu red doméstica',
            'Únicamente el nombre comercial del fabricante de la cámara',
            'La factura eléctrica de la compañía suministradora',
            'El historial de llamadas de tu línea fija analógica'
          ],
          answer: 0,
          explanation: 'Muchos dispositivos IoT carecen de cifrado sólido o parches; comprometerlos expone tu privacidad física y permite pivotar hacia laptops o celulares de la misma red.'
        },
        {
          topic: 'Datos de estudiantes y servicios en la nube',
          prompt: 'Un portal escolar sufre una fuga donde quedaron expuestos correos institucionales, matrículas y becas. ¿Cuál es el impacto inmediato más probable para el alumnado?',
          options: [
            'Campañas de phishing muy creíbles dirigidas con su matrícula real haciéndose pasar por control escolar o bancos',
            'Descompostura física de las pantallas de sus computadoras portátiles',
            'Pérdida automática de créditos académicos aprobados en papel',
            'Bloqueo definitivo de sus antenas Bluetooth'
          ],
          answer: 0,
          explanation: 'Con datos reales filtrados (matrícula, carrera, correo), los atacantes elevan enormemente la credibilidad de sus engaños (spear phishing).'
        }
      ]
    },

    c1_m1_sombreros: {
      id: 'c1_m1_sombreros',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 1 · Introducción a la Ciberseguridad',
      title: '¿De Qué Color es mi Sombrero?',
      tag: 'Perfiles · 8 casos',
      engine: 'match',
      hudLabel: 'Perfil',
      timeLimitSec: 240,
      leftHeader: 'Perfil de atacante / actor',
      rightHeader: 'Conducta y motivación',
      intro: 'Empareja cada perfil de hacker o actor de amenazas según la taxonomía oficial de Introducción a la Ciberseguridad.',
      pairs: [
        { icon: '🤍', left: 'Sombrero Blanco (Hacker ético)', right: 'Evalúa sistemas con autorización escrita para encontrar fallas y ayudar a corregirlas.' },
        { icon: '🩶', left: 'Sombrero Gris', right: 'Explora vulnerabilidades sin permiso previo, pero sin intención maliciosa; a veces las reporta o publica.' },
        { icon: '🖤', left: 'Sombrero Negro', right: 'Intruso que irrumpe en sistemas ajenos sin autorización buscando lucro ilícito, robo o sabotaje.' },
        { icon: '🧰', left: 'Script Kiddie', right: 'Principiante sin dominio técnico profundo que lanza scripts o herramientas ya hechas por otros.' },
        { icon: '🕵️', left: 'Broker de vulnerabilidades', right: 'Descubre fallas 0-day y las vende al mejor postor (gobiernos o terceros) en lugar de reportarlas al fabricante.' },
        { icon: '📢', left: 'Hacktivista', right: 'Realiza desfiguraciones web o filtraciones para protestar por causas políticas, ambientales o sociales.' },
        { icon: '🏛️', left: 'Patrocinado por un Estado (APT)', right: 'Grupo con amplios recursos financiado por un gobierno para espionaje estratégico o sabotaje de infraestructura.' },
        { icon: '🏢', left: 'Amenaza Interna (Insider)', right: 'Empleado, excolaborador o contratista que abusa de su acceso legítimo por descuido o represalia.' }
      ]
    },

    c1_m1_stuxnet: {
      id: 'c1_m1_stuxnet',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 1 · Introducción a la Ciberseguridad',
      title: 'Brechas Reales y Guerra Cibernética',
      tag: 'Misión · 5 etapas',
      engine: 'cases',
      hudLabel: 'Misión',
      timeLimitSec: 300,
      intro: 'Analiza expedientes históricos de ciberguerra y ciberespionaje (Stuxnet, infraestructuras críticas y sabotaje físico).',
      stages: [
        {
          type: 'choice',
          title: 'Etapa 1 · Salto a una red aislada (Air-Gapped)',
          evidence: 'EXPEDIENTE PLANTA INDUSTRIAL:\n- Las computadoras de control NO tienen salida a Internet.\n- Sin embargo, el gusano apareció ejecutándose en estaciones Windows de ingeniería.\n- Contratistas llevaron presentaciones y software de mantenimiento desde laptops externas.',
          prompt: '¿Cómo logró Stuxnet infiltrarse en instalaciones industriales físicamente desconectadas de Internet?',
          options: [
            'Propagándose mediante memorias USB infectadas aprovechando vulnerabilidades 0-day de Windows y archivos de acceso directo (.lnk)',
            'Mediante satélites de televisión abierta enviando paquetes TCP por cable coaxial',
            'Adivinando contraseñas de Wi-Fi público desde 40 kilómetros de distancia',
            'Modificando físicamente los transformadores eléctricos de la ciudad'
          ],
          answer: 0,
          explanation: 'El vector USB permitió cruzar la brecha física (air-gap) entre redes corporativas o de contratistas y los equipos aislados de control industrial.'
        },
        {
          type: 'choice',
          title: 'Etapa 2 · Objetivo real de Stuxnet en PLCs',
          evidence: 'ANÁLISIS DE PAYLOAD:\n- En máquinas de oficina comunes el malware permanece inactivo sin destruir discos.\n- Al detectar controladores lógicos programables (PLC) Siemens Step7 con variadores específicos, altera sus frecuencias.',
          prompt: '¿Por qué Stuxnet no dañaba las PCs domésticas y qué buscaba provocar en los PLC industriales?',
          options: [
            'Era un arma de precisión diseñada para hacer girar las centrifugadoras a velocidades destructivas mientras reportaba lecturas normales al operador',
            'Buscaba mostrar anuncios emergentes y robar cuentas de videojuegos',
            'Cifraba fotos familiares pidiendo un rescate en tarjetas de regalo',
            'Solo intentaba minar criptomonedas usando las impresoras de oficina'
          ],
          answer: 0,
          explanation: 'Stuxnet marcó un hito en la ciberguerra al demostrar que código malicioso podía causar daño físico real sobre maquinaria industrial sin alertar al monitor del operador.'
        },
        {
          type: 'choice',
          title: 'Etapa 3 · Infraestructura Crítica y Convergencia IT/OT',
          evidence: 'SECTOR ENERGÍA Y AGUA:\n- Planta potabilizadora conecta su red de sensores SCADA al ERP administrativo para emitir reportes automáticos.\n- Un empleado administrativo cae en phishing y el atacante alcanza los paneles de dosificación química.',
          prompt: '¿Qué lección fundamental ilustra este incidente sobre infraestructuras críticas modernas?',
          options: [
            'Al conectar entornos IT (oficina) con OT (operación industrial), un ataque común de correo puede escalar hacia riesgos físicos y servicios públicos',
            'Las plantas de agua nunca usan sistemas computarizados',
            'Basta instalar un antivirus gratuito en el ERP para blindar válvulas industriales',
            'El tráfico SCADA es invisible para cualquier firewall'
          ],
          answer: 0,
          explanation: 'La convergencia IT/OT exige segmentación estricta (zonas y conductos / DMZ industrial) para que un compromiso administrativo no alcance sistemas físicos.'
        },
        {
          type: 'choice',
          title: 'Etapa 4 · Brecha Equifax y deuda técnica de parches',
          evidence: 'INFORME POST-MORTEM:\n- Marco Apache Struts tenía un parche crítico publicado meses atrás.\n- El servidor web público no se actualizó ni se segmentó.\n- Atacantes extrajeron datos financieros de más de 140 millones de personas.',
          prompt: '¿Qué falla organizacional permitió una de las brechas financieras más costosas de la historia?',
          options: [
            'Falta de gestión oportuna de inventario y parches sobre vulnerabilidades críticas ya conocidas y con solución disponible',
            'Uso de teclados inalámbricos sin baterías recargables',
            'Exceso de cifrado AES-256 en las copias de respaldo',
            'Haber contratado un seguro contra incendios'
          ],
          answer: 0,
          explanation: 'Gran parte de las megabrechas no usan 0-days exóticos sino vulnerabilidades conocidas sin parchar combinadas con poca visibilidad de red.'
        },
        {
          type: 'choice',
          title: 'Etapa 5 · Atribución y objetivos de la ciberguerra',
          evidence: 'REPORTE ESTRATÉGICO:\n- Durante un conflicto geopolítico, caen simultáneamente sitios bancarios, redes eléctricas regionales y telecomunicaciones mediante ataques coordinados.',
          prompt: '¿Por qué la ciberguerra preocupa tanto a las agencias de defensa nacional en comparación con el cibercrimen común?',
          options: [
            'Porque busca paralizar servicios esenciales (energía, finanzas, transporte, salud) de forma asimétrica, rápida y con atribución difícil',
            'Porque solo afecta a consolas de videojuegos los fines de semana',
            'Porque los atacantes siempre firman con su nombre y dirección fiscal',
            'Porque requiere obligatoriamente tropas terrestres frente a cada servidor'
          ],
          answer: 0,
          explanation: 'Las operaciones cibernéticas estatales pueden desestabilizar infraestructura crítica a distancia con bajo costo relativo y alta dificultad para probar autoría inmediata.'
        }
      ]
    },

    // =========================================================================
    // MÓDULO 2 · ATAQUES, CONCEPTOS Y TÉCNICAS
    // =========================================================================
    c1_m2_clinica: {
      id: 'c1_m2_clinica',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 2 · Ataques, Conceptos y Técnicas',
      title: 'Clínica de Síntomas de Malware',
      tag: 'Diagnóstico · 7 cuadros',
      engine: 'scenarios',
      hudLabel: 'Diagnóstico',
      timeLimitSec: 270,
      intro: 'Examina los síntomas clínicos de cada equipo infectado y emite el diagnóstico exacto de malware o técnica de engaño.',
      items: [
        {
          topic: 'Síntoma 1 · Propagación autónoma',
          prompt: 'Un equipo de contabilidad queda lento y el firewall interno muestra cientos de intentos de conexión saliente por el puerto SMB (445) hacia toda la subred sin que nadie haya abierto archivos ni correos nuevos. ¿Qué infectó la red?',
          options: ['Gusano (Worm)', 'Troyano pasivo', 'Adware de navegador', 'Scareware'],
          answer: 0,
          explanation: 'El gusano se replica de forma autónoma explotando vulnerabilidades de red sin requerir interacción del usuario.'
        },
        {
          topic: 'Síntoma 2 · Secuestro de archivos',
          prompt: 'Al encender la estación de diseño, todos los proyectos .psd y PDFs ahora terminan en `.locked99` y aparece una pantalla roja exigiendo transferir criptomonedas en 48 horas. ¿Cuál es el diagnóstico?',
          options: ['Ransomware', 'Spyware', 'Rootkit de solo lectura', 'Keylogger de hardware'],
          answer: 0,
          explanation: 'El ransomware cifra los archivos del usuario o bloquea el sistema para extorsionar económicamente por la clave.'
        },
        {
          topic: 'Síntoma 3 · Disfraz legítimo',
          prompt: 'Un estudiante descarga un supuesto "activador gratuito de suite ofimática". El instalador sí muestra una ventana de licencia, pero en segundo plano abre una puerta trasera hacia la PC del atacante. ¿Cómo se clasifica?',
          options: ['Caballo de Troya (Troyano)', 'Gusano de red', 'Bombardeo DDoS', 'Phishing por voz'],
          answer: 0,
          explanation: 'El troyano se oculta dentro de software aparentemente útil o legítimo para engañar al usuario y ejecutar carga maliciosa.'
        },
        {
          topic: 'Síntoma 4 · Infección invisible al sistema',
          prompt: 'El tráfico saliente del servidor delata exfiltración constante, pero al listar procesos con el Administrador de tareas o buscar archivos ocultos en el disco, no aparece nada sospechoso porque modificó llamadas del núcleo del SO. ¿Qué hay instalado?',
          options: ['Rootkit', 'Adware', 'Bloqueador de ventanas emergentes', 'Cookie de sesión'],
          answer: 0,
          explanation: 'Un rootkit obtiene privilegios administrativos o de kernel para ocultar procesos, archivos y conexiones de las herramientas de monitoreo.'
        },
        {
          topic: 'Síntoma 5 · Alarma falsa en pantalla',
          prompt: 'Mientras navegas aparece un aviso intermitente a pantalla completa con sirena: "¡SU WINDOWS TIENE 47 VIRUS CRÍTICOS! Llame ya o pague $49 USD para limpiar ahora". ¿Qué técnica es?',
          options: ['Scareware', 'Criptojacking', 'SQL Injection', 'ARP Poisoning'],
          answer: 0,
          explanation: 'El scareware usa miedo e ingeniería social para asustar al usuario y convencerlo de pagar por software falso o instalar malware real.'
        },
        {
          topic: 'Síntoma 6 · Captura silenciosa',
          prompt: 'Después de visitar un café internet, las credenciales bancarias de un usuario son usadas horas después aunque el sitio del banco sí tenía HTTPS válido. El equipo tenía instalado un programa que registraba cada tecla pulsada. ¿Qué es?',
          options: ['Keylogger (tipo de Spyware)', 'Gusano de correo', 'Firewall personal', 'Balanceador de carga'],
          answer: 0,
          explanation: 'Un keylogger registra pulsaciones del teclado antes de que los datos se cifren al viajar por HTTPS, robando claves directamente en el endpoint.'
        },
        {
          topic: 'Síntoma 7 · Señuelo físico en estacionamiento',
          prompt: 'Un atacante deja una memoria USB etiquetada como "Bonos Confidenciales 2026" en la recepción de la empresa esperando que un empleado curioso la conecte a su PC corporativa. ¿Qué técnica empleó?',
          options: ['Baiting (Cebo)', 'Vishing', 'Smishing', 'Pharming'],
          answer: 0,
          explanation: 'El baiting aprovecha la curiosidad o codicia mediante un medio físico o descarga prometedora para que la víctima detone la infección.'
        }
      ]
    },

    c1_m2_crack: {
      id: 'c1_m2_crack',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 2 · Ataques, Conceptos y Técnicas',
      title: 'Ataques de Contraseña y Craqueo',
      tag: 'Laboratorio · 6 pruebas',
      engine: 'scenarios',
      hudLabel: 'Prueba',
      timeLimitSec: 270,
      intro: 'Distingue las técnicas reales de ataque a contraseñas (spraying, diccionario, fuerza bruta, rainbow tables y credential stuffing) y cómo frenarlas.',
      items: [
        {
          topic: 'Evitando el bloqueo de cuentas',
          prompt: 'La política de Active Directory bloquea una cuenta tras 5 intentos fallidos. Un atacante prueba la clave "Primavera2026!" una sola vez contra 1,200 usuarios distintos en lugar de insistir en un solo correo. ¿Qué técnica usa?',
          options: ['Password Spraying', 'Fuerza bruta exhaustiva', 'Tabla arcoíris local', 'Inyección LDAP'],
          answer: 0,
          explanation: 'Password spraying prueba pocas contraseñas populares sobre muchas cuentas para evadir el umbral de bloqueo por usuario.'
        },
        {
          topic: 'Listas filtradas de palabras comunes',
          prompt: 'Para romper un hash filtrado offline, una herramienta prueba primero millones de palabras reales, nombres de equipos de fútbol y combinaciones como `Qwerty123` antes de intentar letras al azar. ¿Qué método aplica?',
          options: ['Ataque de diccionario', 'Pass-the-ticket', 'ARP spoofing', 'Bluejacking'],
          answer: 0,
          explanation: 'El ataque de diccionario aprovecha palabras comunes y variantes filtradas porque son muchísimo más rápidas que probar todas las combinaciones posibles.'
        },
        {
          topic: 'Hashes precalculados vs. Salt',
          prompt: 'Obtuviste una base filtrada con hashes MD5 sin salt. ¿Qué herramienta precalculada acelera buscar qué texto plano corresponde a cada hash y qué defensa la vuelve inútil?',
          options: [
            'Rainbow Tables (tablas arcoíris); se neutralizan agregando un "salt" aleatorio único por usuario antes de hashear',
            'Tablas de enrutamiento BGP; se neutralizan desactivando DNS',
            'Certificados raíz; se neutralizan cambiando el fondo de pantalla',
            'Listas ACL; se neutralizan reiniciando el switch'
          ],
          answer: 0,
          explanation: 'Un salt único obliga a recalcular tablas para cada usuario individual, destruyendo la ventaja de las rainbow tables precomputadas.'
        },
        {
          topic: 'Reutilización entre sitios web',
          prompt: 'Un usuario emplea el mismo correo y contraseña en un foro de videojuegos que sufrió una brecha y en su correo corporativo. Un bot automatizado prueba esos pares filtrados en el portal de la empresa. ¿Qué ataque ocurre?',
          options: ['Credential Stuffing', 'Shoulder Surfing', 'Tailgating', 'Pretexting'],
          answer: 0,
          explanation: 'Credential stuffing reutiliza pares usuario/contraseña robados en un sitio para entrar en otros servicios donde la víctima repitió la clave.'
        },
        {
          topic: 'Fuerza bruta y longitud de clave',
          prompt: '¿Por qué pasar de una contraseña de 8 caracteres a una frase de 15 caracteres impacta drásticamente contra un ataque de fuerza bruta?',
          options: [
            'Porque el espacio de combinaciones crece exponencialmente con cada carácter adicional, multiplicando el tiempo de cómputo de horas a siglos',
            'Porque los servidores prohíben usar fuerza bruta si hay más de 10 letras',
            'Porque las frases largas se convierten automáticamente en certificados X.509',
            'Porque las contraseñas largas desactivan el protocolo TCP'
          ],
          answer: 0,
          explanation: 'La longitud domina la entropía exponencialmente: añadir caracteres hace inviable probar todas las permutaciones posibles.'
        },
        {
          topic: 'Control definitivo ante robo de clave',
          prompt: 'Incluso si un atacante logra descifrar la contraseña de un usuario mediante diccionario o phishing, ¿qué medida detiene el acceso en la gran mayoría de intentos?',
          options: [
            'Autenticación Multifactor (MFA) basada en app autenticadora o llave FIDO2',
            'Escribir la contraseña en mayúsculas',
            'Cambiar el nombre de la red Wi-Fi de la casa',
            'Usar modo incógnito en el navegador'
          ],
          answer: 0,
          explanation: 'MFA exige un segundo factor (algo que tienes o eres) que el atacante no obtiene al robar solo la contraseña.'
        }
      ]
    },

    c1_m2_hwsw: {
      id: 'c1_m2_hwsw',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 2 · Ataques, Conceptos y Técnicas',
      title: 'Vulnerabilidades HW vs SW (Spectre & SynFUL)',
      tag: 'Radar · 6 análisis',
      engine: 'builder',
      mode: 'zones',
      hudLabel: 'Ronda',
      timeLimitSec: 270,
      intro: 'Clasifica vulnerabilidades de hardware (Spectre, Meltdown, Rowhammer), software/firmware (Desbordamiento de búfer, SynFUL Knock) y sus mitigaciones.',
      stages: [
        {
          title: 'Etapa 1 · Origen de la Vulnerabilidad (Hardware vs Software/Firmware)',
          instruction: 'Arrastra o asigna cada falla conocida de la industria al dominio técnico donde nace.',
          zones: [
            { id: 'hw', label: '⚙️ Vulnerabilidad de Hardware', hint: 'Diseño físico de CPU, memoria RAM o microarquitectura.' },
            { id: 'sw', label: '💻 Vulnerabilidad de Software / Firmware', hint: 'Errores en código de aplicación, sistema operativo o imagen IOS.' }
          ],
          items: [
            { label: 'Spectre (ejecución especulativa de CPU)', zone: 'hw' },
            { label: 'Meltdown (lectura de memoria kernel vía caché CPU)', zone: 'hw' },
            { label: 'Rowhammer (alteración de bits en celdas DRAM vecinas)', zone: 'hw' },
            { label: 'SynFUL Knock (implante en firmware de router Cisco IOS)', zone: 'sw' },
            { label: 'Buffer Overflow (escritura fuera de límites en memoria)', zone: 'sw' },
            { label: 'Condición de carrera (Race Condition en código)', zone: 'sw' }
          ]
        },
        {
          title: 'Etapa 2 · Impacto y Estrategia de Mitigación',
          instruction: 'Relaciona cada concepto técnico con el riesgo o respuesta oficial correspondiente.',
          zones: [
            { id: 'det', label: '🔍 Mecanismo de Explotación', hint: 'Cómo aprovecha la falla el atacante.' },
            { id: 'mit', label: '🛡️ Remediación / Defensa', hint: 'Qué se aplica para cerrar o mitigar la brecha.' }
          ],
          items: [
            { label: 'Canal lateral por tiempo en caché L1/L3 (Spectre/Meltdown)', zone: 'det' },
            { label: 'Paquetes TCP manipulados para activar puerta trasera IOS (SynFUL)', zone: 'det' },
            { label: 'Validación estricta de límites de entrada y ASLR/DEP', zone: 'mit' },
            { label: 'Actualización de microcódigo de procesador y parches de kernel', zone: 'mit' },
            { label: 'Verificación de integridad/hashes de imágenes Cisco IOS en arranque', zone: 'mit' },
            { label: 'Sobreescritura de dirección de retorno en la pila (Stack)', zone: 'det' }
          ]
        }
      ]
    },

    c1_m2_botnet: {
      id: 'c1_m2_botnet',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 2 · Ataques, Conceptos y Técnicas',
      title: 'Botnet & Criptojacking Defense',
      tag: 'Defensa · 8 conceptos',
      engine: 'match',
      hudLabel: 'Concepto',
      timeLimitSec: 240,
      leftHeader: 'Amenaza / Elemento',
      rightHeader: 'Función en la red o defensa',
      intro: 'Domina cómo operan las botnets, servidores C2, ataques DDoS, SEO poisoning y criptojacking en navegadores y servidores.',
      pairs: [
        { icon: '🤖', left: 'Bot / Zombi', right: 'Equipo comprometido que obedece órdenes remotas de un atacante sin que su dueño lo note.' },
        { icon: '🕸️', left: 'Botnet', right: 'Red coordinada de miles de dispositivos infectados que actúan en conjunto bajo un mismo control.' },
        { icon: '📡', left: 'Servidor C2 (Comando y Control)', right: 'Infraestructura usada por el botmaster para enviar instrucciones, actualizaciones o ataques a sus bots.' },
        { icon: '🌊', left: 'Ataque DDoS', right: 'Inundación masiva de tráfico desde múltiples nodos para saturar enlaces o tumbar un servicio.' },
        { icon: '⛏️', left: 'Criptojacking', right: 'Uso secreto del CPU/GPU de la víctima (vía web o binario) para minar criptomonedas sin permiso.' },
        { icon: '🔎', left: 'Envenenamiento SEO', right: 'Manipular buscadores para posicionar páginas falsas cargadas con malware en los primeros resultados.' },
        { icon: '🕳️', left: 'DNS Sinkhole', right: 'Control defensivo que redirige peticiones hacia dominios C2 conocidos hacia un servidor seguro de monitoreo.' },
        { icon: '🧱', left: 'Filtrado de salida (Egress) y Rate Limiting', right: 'Mitiga la comunicación hacia bots externos y absorbe ráfagas anómalas antes de agotar el servicio.' }
      ]
    },

    // =========================================================================
    // MÓDULO 3 · PROTEGIENDO SUS DATOS Y SU PRIVACIDAD
    // =========================================================================
    c1_m3_nist: {
      id: 'c1_m3_nist',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 3 · Protegiendo sus Datos y su Privacidad',
      title: 'Forja de Contraseñas NIST',
      tag: 'Validador · NIST 800-63B',
      engine: 'nist_forge',
      hudLabel: 'Etapa NIST',
      timeLimitSec: 270,
      intro: 'Diseña frases de contraseña sólidas en el validador en vivo según NIST SP 800-63B y evalúa políticas modernas vs. mitos obsoletos.',
      forgeChallenge: {
        title: 'Laboratorio Interactivo · Forja una Frase de Contraseña NIST',
        instruction: 'Escribe una contraseña de prueba (NO uses tu clave personal real) que cumpla con todos los requisitos modernos de NIST SP 800-63B.',
        minLength: 14,
        blockedWords: ['password', '123456', 'qwerty', 'admin', 'cisco', 'infotec', 'letmein', 'mexico', 'verano2026']
      },
      quiz: [
        {
          prompt: 'Según la guía NIST SP 800-63B, ¿qué pesa más para resistir ataques modernos?',
          options: [
            'Longitud suficiente (frases de contraseña memorables) y verificar contra listas de claves filtradas',
            'Exigir cambiar una clave corta de 8 caracteres cada 30 días sin falta',
            'Prohibir espacios y obligar a usar exactamente un símbolo específico al final',
            'Usar el nombre de tu mascota seguido del año de nacimiento'
          ],
          answer: 0,
          explanation: 'NIST prioriza longitud (ideal 12–16+ caracteres o passphrases) y bloqueo de contraseñas comunes o comprometidas, eliminando rotaciones forzadas arbitrarias.'
        },
        {
          prompt: '¿Por qué NIST desaconseja exigir rotación periódica obligatoria (ej. cada 30 días) cuando no hay sospecha de compromiso?',
          options: [
            'Porque lleva a los usuarios a crear patrones predecibles (Clave1, Clave2...) o anotarlas, debilitando la seguridad real',
            'Porque los servidores Linux no permiten cambiar contraseñas más de una vez al año',
            'Porque cambiar contraseñas borra las copias de seguridad en la nube',
            'Porque reduce el ancho de banda de la tarjeta de red'
          ],
          answer: 0,
          explanation: 'Las rotaciones forzadas frecuentes generan variaciones triviales predecibles; se debe cambiar la clave inmediatamente solo si existe indicio de compromiso.'
        },
        {
          prompt: 'Tienes 60 cuentas distintas entre banca, nube, correo y escuela. ¿Cuál es la práctica recomendada para no repetir claves ni olvidarlas?',
          options: [
            'Usar un gestor de contraseñas confiable protegido con una frase maestra robusta y MFA',
            'Usar exactamente la misma contraseña compleja en todas las páginas',
            'Guardar todas las contraseñas en un archivo `claves.txt` en el escritorio sin cifrar',
            'Enviar tus contraseñas en un chat contigo mismo sin bloqueo'
          ],
          answer: 0,
          explanation: 'Un gestor permite contraseñas únicas y aleatorias por servicio sin tener que memorizar decenas de secretos.'
        },
        {
          prompt: '¿Qué ventaja aporta activar llaves de acceso / autenticadores TOTP frente a recibir códigos de verificación por SMS?',
          options: [
            'Evitan riesgos de SIM swapping e interceptación de telefonía celular al validar criptográficamente en el dispositivo',
            'No requieren conexión eléctrica en los servidores de destino',
            'Funcionan únicamente cuando el teléfono está en modo avión permanente',
            'Permiten compartir una misma cuenta entre cinco personas sin registro'
          ],
          answer: 0,
          explanation: 'Los SMS pueden desviarse mediante fraude de portabilidad o SIM swapping; las apps TOTP o llaves FIDO2 resisten mucho mejor estos ataques.'
        }
      ]
    },

    c1_m3_lupa: {
      id: 'c1_m3_lupa',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 3 · Protegiendo sus Datos y su Privacidad',
      title: 'Lupa: Phishing, OAuth y Términos',
      tag: 'Inspector · 5 casos',
      engine: 'cases',
      hudLabel: 'Inspección',
      timeLimitSec: 270,
      intro: 'Inspecciona cabeceras de correo, URLs engañosas, pantallas de permisos OAuth y cláusulas ocultas en Términos de Servicio.',
      stages: [
        {
          type: 'choice',
          title: 'Inspección 1 · URL homoglífica en aviso bancario',
          evidence: 'REMITENTE MOSTRADO: "Seguridad Banco Nacional" <alertas@seguridad-bnc-mx.top>\nENLACE DEL BOTÓN: https://mi-banca-nacional.com.verificar-acceso.xyz/login\nASUNTO: "URGENTE: Cargo no reconocido de $18,450 MXN, cancele en 15 minutos"',
          prompt: '¿Qué par de indicadores delata de inmediato que este correo es phishing?',
          options: [
            'El dominio real raíz del enlace es `verificar-acceso.xyz` (no del banco) y el remitente usa un dominio `.top` con falsa urgencia',
            'Que el enlace empiece con `https://` porque los bancos nunca usan HTTPS',
            'Que el asunto mencione pesos mexicanos',
            'Que el botón esté escrito en español'
          ],
          answer: 0,
          explanation: 'Aunque tenga HTTPS y use el nombre del banco como subdominio, siempre manda el dominio principal justo antes de la primera barra (`verificar-acceso.xyz`).'
        },
        {
          type: 'choice',
          title: 'Inspección 2 · Pantalla de consentimiento OAuth abusiva',
          evidence: 'APP: "Quiz: ¿Qué personaje histórico eres?"\nPERMISO SOLICITADO CON GOOGLE/MICROSOFT:\n- Leer, enviar y eliminar permanentemente correos de tu bandeja.\n- Ver y descargar todos tus archivos de Drive.',
          prompt: '¿Qué riesgo asumes si haces clic en "Permitir" en esta ventana OAuth legítima de tu proveedor?',
          options: [
            'Entregas tokens de acceso total a tu correo y nube a un tercero desconocido sin siquiera haber entregado tu contraseña',
            'Tu pantalla cambia de resolución automáticamente',
            'Se desactiva el antivirus local de Windows Defender',
            'Ninguno, porque OAuth solo comparte tu foto de perfil aunque pida Drive'
          ],
          answer: 0,
          explanation: 'El abuso de OAuth (Consent Phishing) otorga permisos persistentes a apps maliciosas. Siempre revisa qué alcances (scopes) pide una aplicación.'
        },
        {
          type: 'choice',
          title: 'Inspección 3 · Cláusula en Términos de Servicio (ToS)',
          evidence: 'EXTRACTO TÉRMINOS DE SERVICIO (App de edición gratis):\n"Al subir contenido, otorgas una licencia mundial, irrevocable y libre de regalías para usar, reproducir y compartir tus archivos y metadatos con socios comerciales..."',
          prompt: '¿Por qué leer puntos clave de los Términos de Servicio y Aviso de Privacidad protege tus datos personales y laborales?',
          options: [
            'Porque muchas plataformas se reservan derechos amplios sobre documentos subidos o compartición con terceros si aceptas sin revisar',
            'Porque te regalan suscripción premium si los lees completos',
            'Porque los términos definen la velocidad en Mbps de tu Wi-Fi',
            'Porque al leerlos se cifra automáticamente el disco duro'
          ],
          answer: 0,
          explanation: 'Subir documentos internos de trabajo a servicios gratuitos con licencias amplias puede violar confidencialidad corporativa y exponer propiedad intelectual.'
        },
        {
          type: 'choice',
          title: 'Inspección 4 · Red Wi-Fi abierta en aeropuerto',
          evidence: 'REDES DISPONIBLES:\n1) Aeropuerto_Free_WiFi (Sin candado)\n2) Aeropuerto_Invitados_5G (Sin candado, señal muy fuerte junto a tu mesa)',
          prompt: 'Necesitas revisar urgentemente un portal corporativo desde esa cafetería sin red celular estable. ¿Qué combinación es segura?',
          options: [
            'Conectarte usando VPN confiable (túnel cifrado), verificar HTTPS estricto y evitar operaciones sensibles sin cifrar',
            'Desactivar el firewall del equipo para que la red sea más rápida',
            'Conectarte sin VPN y aceptar cualquier advertencia de certificado inválido',
            'Compartir tu carpeta de Documentos en la red local'
          ],
          answer: 0,
          explanation: 'En redes públicas abundan los puntos de acceso falsos (Evil Twin) y escuchas pasivas; una VPN cifra todo el tráfico entre tu equipo y el servidor VPN.'
        },
        {
          type: 'choice',
          title: 'Inspección 5 · Smishing de paquetería',
          evidence: 'SMS RECIBIDO:\n"Correos: Su paquete MX8841 fue retenido por falta de código postal. Actualice ahora en http://bit.ly/3xPagoMx"',
          prompt: '¿Cómo verificas de forma segura si realmente tienes un envío pendiente sin caer en smishing?',
          options: [
            'Entrar manualmente al sitio oficial de la paquetería escribiendo su URL en el navegador o llamando al número oficial, nunca desde el enlace corto del SMS',
            'Responder el SMS enviando tu dirección y número de tarjeta',
            'Abrir el enlace corto e ingresar tu NIP bancario para pagar $5 MXN de aduana',
            'Reenviar el SMS a todos tus contactos para preguntar'
          ],
          answer: 0,
          explanation: 'Nunca sigas enlaces acortados de mensajes no solicitados; consulta siempre por canales oficiales verificados.'
        }
      ]
    },

    c1_m3_custodia: {
      id: 'c1_m3_custodia',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 3 · Protegiendo sus Datos y su Privacidad',
      title: 'EFS, Respaldos y Borrado Seguro',
      tag: 'Flujo · 3 etapas',
      engine: 'builder',
      mode: 'order_and_zones',
      hudLabel: 'Etapa',
      completionText: 'Completaste los flujos de cifrado EFS/BitLocker, estrategia de respaldos 3-2-1 y destrucción segura de datos.',
      timeLimitSec: 270,
      intro: 'Domina cómo proteger archivos en Windows (EFS vs BitLocker), diseñar respaldos resistentes a ransomware y eliminar discos al darlos de baja.',
      stages: [
        {
          type: 'zones',
          title: 'Clasifica Controles de Custodia: Cifrado vs. Respaldo vs. Destrucción',
          instruction: 'Ubica cada herramienta o práctica en el pilar de protección de datos que le corresponde.',
          zones: [
            { id: 'cif', label: '🔐 Cifrado (EFS / Disco)', hint: 'Protege archivos o volúmenes contra lectura física/local.' },
            { id: 'bkp', label: '💾 Respaldos (3-2-1)', hint: 'Garantiza recuperación tras falla o ransomware.' },
            { id: 'wipe', label: '🧹 Borrado / Destrucción Segura', hint: 'Impide recuperación forense al desechar equipos.' }
          ],
          items: [
            { label: 'EFS (Encrypting File System) por carpeta/archivo NTFS', zone: 'cif' },
            { label: 'BitLocker / FileVault (cifrado completo de unidad)', zone: 'cif' },
            { label: 'Regla 3-2-1 (3 copias, 2 medios, 1 fuera de línea/sitio)', zone: 'bkp' },
            { label: 'Copia inmutable desconectada (Air-gapped backup)', zone: 'bkp' },
            { label: 'Sobreescritura segura (SDelete / wipe) o Secure Erase SSD', zone: 'wipe' },
            { label: 'Desmagnetización (degaussing) o trituración física de platos', zone: 'wipe' }
          ]
        },
        {
          type: 'order',
          title: 'Ciclo de Vida Seguro al Donar o Desechar una Laptop Corporativa',
          instruction: 'Ordena los pasos correctos antes de entregar una laptop usada fuera de la empresa.',
          correctOrder: [
            '1. Inventariar información sensible y verificar respaldos vigentes en nube/servidor',
            '2. Respaldar archivos necesarios y validar su restauración íntegra',
            '3. Cerrar sesiones activas y revocar certificados o tokens del equipo',
            '4. Ejecutar borrado seguro certificado (Secure Erase / sobreescritura NIST 800-88) o destrucción física del disco',
            '5. Reinstalar sistema limpio o registrar el certificado de disposición final'
          ]
        },
        {
          type: 'zones',
          title: 'EFS vs. Borrado Tradicional: Verdades y Errores Comunes',
          instruction: 'Separa las prácticas realmente seguras de los falsos mitos que dejan expuestos tus datos.',
          zones: [
            { id: 'ok', label: '✅ Práctica Segura Real', hint: 'Protege de verdad ante robo o análisis forense.' },
            { id: 'myth', label: '⚠️ Error / Falsa Seguridad', hint: 'Los datos siguen recuperables o vulnerables.' }
          ],
          items: [
            { label: 'Vaciar únicamente la Papelera de reciclaje antes de vender un disco', zone: 'myth' },
            { label: 'Dejar el único respaldo USB conectado siempre a la misma PC con ransomware', zone: 'myth' },
            { label: 'Respaldar la llave de recuperación de EFS/BitLocker en lugar seguro aparte', zone: 'ok' },
            { label: 'Hacer formato rápido de Windows antes de regalar el HDD', zone: 'myth' },
            { label: 'Probar periódicamente que las copias de seguridad sí restauran archivos', zone: 'ok' },
            { label: 'Separar archivos confidenciales cifrados y mantener una copia offline', zone: 'ok' }
          ]
        }
      ]
    },

    // =========================================================================
    // MÓDULO 4 · PROTEGIENDO A LA ORGANIZACIÓN
    // =========================================================================
    c1_m4_topologia: {
      id: 'c1_m4_topologia',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 4 · Protegiendo a la Organización',
      title: 'Mapa de Firewalls, IDS/IPS y Honeypot',
      tag: 'Topología · 3 rondas',
      engine: 'builder',
      mode: 'zones',
      hudLabel: 'Zona de Red',
      timeLimitSec: 270,
      intro: 'Ubica controles perimetrales, sistemas de detección/prevención, honeypots y dispositivos de red en la zona arquitectónica correcta.',
      stages: [
        {
          title: 'Ronda 1 · Defensa en Capas y Zonas de Red',
          instruction: 'Asigna cada control o activo a su zona correcta dentro de la arquitectura empresarial.',
          zones: [
            { id: 'perim', label: '🧱 Perímetro y DMZ', hint: 'Frontera hacia Internet y servicios públicos.' },
            { id: 'inline', label: '⚡ Inspección y Contención Activa', hint: 'Detecta y bloquea tráfico o malware en tránsito.' },
            { id: 'decoy', label: '🍯 Engaño y Visibilidad', hint: 'Atrae atacantes o recolecta telemetría pasiva.' }
          ],
          items: [
            { label: 'Firewall de próxima generación (NGFW) entre Internet y DMZ', zone: 'perim' },
            { label: 'Servidor web público alojado en la DMZ aislada', zone: 'perim' },
            { label: 'IPS (Sistema de Prevención de Intrusiones) en línea bloqueando exploits', zone: 'inline' },
            { label: 'ASA / UTM con filtrado de aplicaciones y VPN sitio a sitio', zone: 'inline' },
            { label: 'Honeypot (servidor señuelo sin datos reales para estudiar atacantes)', zone: 'decoy' },
            { label: 'IDS (Sistema de Detección pasiva que envía alertas al SIEM)', zone: 'decoy' }
          ]
        },
        {
          title: 'Ronda 2 · ¿IDS pasivo o IPS en línea?',
          instruction: 'Distingue las características técnicas entre un IDS y un IPS.',
          zones: [
            { id: 'ids', label: '👁️ IDS (Detección)', hint: 'Opera fuera de banda (copia/SPAN); alerta sin cortar tráfico.' },
            { id: 'ips', label: '🛑 IPS (Prevención)', hint: 'Opera en línea; descarta paquetes maliciosos en tiempo real.' }
          ],
          items: [
            { label: 'Recibe copia del tráfico vía puerto SPAN o TAP sin introducir latencia al enlace', zone: 'ids' },
            { label: 'No puede detener automáticamente un paquete antes de que llegue al destino', zone: 'ids' },
            { label: 'Todo el tráfico atraviesa sus interfaces directamente (en línea)', zone: 'ips' },
            { label: 'Bloquea escaneos o firmas de exploit al instante cortando la sesión', zone: 'ips' },
            { label: 'Un falso positivo mal afinado puede interrumpir tráfico legítimo de negocio', zone: 'ips' },
            { label: 'Ideal cuando se prioriza cero riesgo de caída ante alertas nuevas', zone: 'ids' }
          ]
        },
        {
          title: 'Ronda 3 · Mecanismos de Contención de Red',
          instruction: 'Clasifica cada tecnología según su función principal de defensa organizacional.',
          zones: [
            { id: 'nac', label: '🪪 Control de Acceso (802.1X / AAA)', hint: 'Quién y en qué estado entra a la red.' },
            { id: 'seg', label: '🚧 Segmentación y Tráfico', hint: 'Aislamiento y filtrado entre áreas internas.' }
          ],
          items: [
            { label: 'Port Security / 802.1X en switches de acceso', zone: 'nac' },
            { label: 'Servidor RADIUS / TACACS+ para autenticar administradores', zone: 'nac' },
            { label: 'VLAN separada para invitados y dispositivos IoT', zone: 'seg' },
            { label: 'ACLs filtrando que invitados no alcancen servidores de nómina', zone: 'seg' }
          ]
        }
      ]
    },

    c1_m4_pentest: {
      id: 'c1_m4_pentest',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 4 · Protegiendo a la Organización',
      title: 'Pentest 5 Pasos, NetFlow y DLP',
      tag: 'Secuencia · 3 etapas',
      engine: 'builder',
      mode: 'order_and_zones',
      hudLabel: 'Etapa',
      completionText: 'Dominaste las 5 fases del pentesting ético y la diferenciación entre NetFlow, SIEM, DLP y hardening.',
      timeLimitSec: 270,
      intro: 'Ordena la metodología oficial de pruebas de penetración en 5 pasos y clasifica tecnologías organizacionales como NetFlow y DLP.',
      stages: [
        {
          type: 'order',
          title: 'Etapa 1 · Las 5 Fases de una Prueba de Penetración (Pentest)',
          instruction: 'Ordena cronológicamente la secuencia estándar de una evaluación ética autorizada.',
          correctOrder: [
            '1. Planificación y Reconocimiento (alcance autorizado y recopilación inicial de información)',
            '2. Escaneo y Enumeración (descubrimiento de puertos activos, servicios y posibles fallas)',
            '3. Obtención de Acceso (explotación controlada de vulnerabilidades detectadas)',
            '4. Mantenimiento de Acceso / Post-explotación (medir persistencia e impacto real)',
            '5. Análisis e Informe Final (documentar hallazgos, evidencias y recomendaciones de remediación)'
          ]
        },
        {
          type: 'zones',
          title: 'Etapa 2 · Visibilidad de Red vs. Prevención de Fuga de Datos (DLP)',
          instruction: 'Clasifica cada descripción bajo NetFlow, DLP o SIEM según corresponda.',
          zones: [
            { id: 'nf', label: '📈 NetFlow', hint: 'Metadatos de quién habló con quién, puertos y volumen.' },
            { id: 'dlp', label: '🔏 DLP (Data Loss Prevention)', hint: 'Evita salida no autorizada de información sensible.' },
            { id: 'siem', label: '🧠 SIEM', hint: 'Correlaciona logs de múltiples plataformas en alertas.' }
          ],
          items: [
            { label: 'Registra IP origen/destino, puertos y bytes transferidos sin guardar el contenido completo', zone: 'nf' },
            { label: 'Detecta picos anormales de tráfico nocturno saliendo hacia una IP desconocida', zone: 'nf' },
            { label: 'Bloquea enviar un archivo con 500 RFC/CURP por correo personal o memoria USB', zone: 'dlp' },
            { label: 'Inspecciona patrones confidenciales en reposo, en uso y en movimiento', zone: 'dlp' },
            { label: 'Reúne eventos de firewall, Active Directory y proxy en un tablero centralizado', zone: 'siem' },
            { label: 'Genera alertas correlacionadas cuando una cuenta falla 20 veces y luego entra desde otro país', zone: 'siem' }
          ]
        },
        {
          type: 'zones',
          title: 'Etapa 3 · Enfoques de Evaluación y Respuesta',
          instruction: 'Separa el propósito de una auditoría/pentest frente a la defensa operativa diaria.',
          zones: [
            { id: 'eval', label: '🎯 Evaluación Ofensiva Autorizada', hint: 'Simular adversarios para medir resiliencia.' },
            { id: 'ops', label: '🛡️ Operación Defensiva Continua', hint: 'Monitoreo y remediación permanente.' }
          ],
          items: [
            { label: 'Obtener autorización por escrito (Rules of Engagement) antes de lanzar escaneos', zone: 'eval' },
            { label: 'Demostrar mediante prueba de concepto cómo un fallo encadenado llega a datos críticos', zone: 'eval' },
            { label: 'Aplicar parches de seguridad semanales y revisar alertas en tiempo real', zone: 'ops' },
            { label: 'Mantener listas de control de acceso y respaldos probados en el SOC', zone: 'ops' }
          ]
        }
      ]
    },

    c1_m4_csirt: {
      id: 'c1_m4_csirt',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 4 · Protegiendo a la Organización',
      title: 'Sala de Crisis: Cisco CSIRT y Riesgos',
      tag: 'Crisis · 5 etapas',
      engine: 'cases',
      hudLabel: 'Crisis',
      timeLimitSec: 300,
      intro: 'Dirige la respuesta corporativa en la Sala de Crisis integrando Cisco CSIRT/PSIRT, gestión de riesgos y continuidad operativa.',
      stages: [
        {
          type: 'choice',
          title: 'Crisis 1 · Rol de CSIRT vs. PSIRT',
          evidence: 'BOLETÍN DE EMERGENCIA:\n- Se detecta un gusano propagándose por la red interna corporativa de Cisco.\n- Al mismo tiempo, un investigador reporta una vulnerabilidad en un modelo de router comercial.',
          prompt: 'Dentro del modelo organizacional de Cisco, ¿qué equipo atiende el incidente interno en la infraestructura y qué equipo gestiona las vulnerabilidades en productos comerciales?',
          options: [
            'CSIRT atiende incidentes de seguridad que afectan a la organización; PSIRT investiga, coordina y publica avisos sobre vulnerabilidades en productos Cisco',
            'CSIRT diseña cables de fibra y PSIRT vende licencias anuales',
            'Ambos equipos solo atienden fallas de impresoras locales',
            'PSIRT borra logs internos y CSIRT fabrica procesadores'
          ],
          answer: 0,
          explanation: 'El CSIRT (Computer Security Incident Response Team) responde a incidentes operativos, mientras el PSIRT (Product Security Incident Response Team) gestiona vulnerabilidades en productos.'
        },
        {
          type: 'choice',
          title: 'Crisis 2 · Las 4 Estrategias frente al Riesgo',
          evidence: 'ACTIVO: Servidor heredado con Windows Server antiguo que sostiene una app menor.\nCOSTO DE REEMPLAZO: Bajo.\nPROBABILIDAD DE COMPROMISO: Crítica.',
          prompt: 'La gerencia decide apagar y retirar definitivamente ese servicio heredado innecesario en lugar de seguir parchándolo. ¿Qué estrategia de manejo de riesgos aplicó?',
          options: [
            'Evitar el riesgo (Risk Avoidance)',
            'Transferir el riesgo (Risk Transfer)',
            'Aceptar el riesgo (Risk Acceptance)',
            'Multiplicar el riesgo'
          ],
          answer: 0,
          explanation: 'Evitar el riesgo consiste en suspender la actividad o retirar el activo que origina la exposición. Mitigar reduce el riesgo con controles, transferir lo comparte (seguros/terceros) y aceptar asume el impacto residual.'
        },
        {
          type: 'choice',
          title: 'Crisis 3 · Playbook de Respuesta ante Ransomware Activo',
          evidence: 'ALERTA SOC 03:14 HRS:\n- 4 estaciones del área de compras comienzan a cifrar archivos en una carpeta compartida.\n- El proceso malicioso sigue conectado al servidor de archivos.',
          prompt: '¿Cuál es la primera acción técnica de CONTENCIÓN recomendada para frenar la propagación sin destruir evidencia volátil útil?',
          options: [
            'Aislar de la red las estaciones comprometidas (desconectar NIC / cuarentena EDR) y revocar sesiones SMB antes de apagarlas bruscamente',
            'Formatear inmediatamente todos los servidores de la empresa sin avisar',
            'Pagar el rescate de inmediato antes de investigar qué pasó',
            'Reenviar el ejecutable sospechoso por correo a todo el personal'
          ],
          answer: 0,
          explanation: 'Aislar la red corta el movimiento lateral y el cifrado sobre carpetas compartidas mientras conserva la memoria RAM y evidencias para análisis.'
        },
        {
          type: 'choice',
          title: 'Crisis 4 · Manuales de Operación (Playbooks) vs. Políticas',
          evidence: 'REVISIÓN DE PREPARACIÓN:\nEl equipo nuevo del SOC no sabe a qué área legal notificar, qué comando usar para aislar un host ni qué prioridad tiene cada incidente.',
          prompt: '¿Qué documento técnico operativo estandariza paso a paso las acciones ante un tipo de incidente específico?',
          options: [
            'Un Playbook (manual de respuesta a incidentes)',
            'El catálogo comercial de proveedores de mobiliario',
            'El aviso de cookies del sitio web público',
            'La lista de cumpleaños del departamento'
          ],
          answer: 0,
          explanation: 'Los playbooks dan pasos reproducibles de triaje, contención, erradicación y comunicación para reducir errores bajo presión.'
        },
        {
          type: 'choice',
          title: 'Crisis 5 · Lecciones Aprendidas y Continuidad (BCP/DRP)',
          evidence: 'CIERRE DE INCIDENTE:\nSe restauraron los sistemas desde copias limpias en 3 horas, se cerró la vulnerabilidad inicial y la dirección convoca a revisión final.',
          prompt: '¿Qué objetivo persigue la reunión post-incidente dentro del ciclo de respuesta?',
          options: [
            'Documentar qué funcionó y qué falló para actualizar controles, reglas de detección y playbooks antes del próximo ataque',
            'Despedir al analista que detectó la alerta para reducir costos',
            'Eliminar todos los registros del SIEM para ahorrar espacio',
            'Deshabilitar el MFA para ahorrar tiempo al iniciar sesión'
          ],
          answer: 0,
          explanation: 'La fase Post-Incidente transforma el aprendizaje real en mejoras medibles de arquitectura, procesos y capacitación.'
        }
      ]
    },

    // =========================================================================
    // MÓDULO 5 · ¿SU FUTURO ESTARÁ EN LA CIBERSEGURIDAD?
    // =========================================================================
    c1_m5_etica: {
      id: 'c1_m5_etica',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 5 · ¿Su Futuro Estará en la Ciberseguridad?',
      title: 'Brújula Ética y Caso @Apollo',
      tag: 'Dilemas · 5 casos',
      engine: 'scenarios',
      hudLabel: 'Dilema',
      timeLimitSec: 240,
      intro: 'Resuelve dilemas éticos y legales reales para futuros especialistas en ciberseguridad, incluyendo el caso formativo @Apollo.',
      items: [
        {
          topic: 'Caso @Apollo · Hallazgo sin autorización',
          prompt: 'Mientras practicas navegación en un portal escolar o comercial descubres que cambiando un parámetro en la URL puedes ver boletas o direcciones de otros usuarios. ¿Qué dicta la ética profesional y el caso @Apollo?',
          options: [
            'Detenerse de inmediato sin descargar ni alterar datos de terceros y reportar el hallazgo responsablemente por el canal oficial',
            'Descargar toda la base de datos para demostrar que eres buen hacker y subirla a redes sociales',
            'Cambiar las calificaciones de tus amigos antes de avisar',
            'Vender el fallo al mejor postor en un foro anónimo'
          ],
          answer: 0,
          explanation: 'Probar o extraer datos ajenos sin permiso escrito cruza la línea legal; la divulgación responsable exige detenerse al confirmar el fallo y notificar de buena fe.'
        },
        {
          topic: 'Alcance en pruebas autorizadas',
          prompt: 'Una empresa te contrata para auditar su sitio `app.empresa.mx`, pero por curiosidad encuentras una falla en un servidor del proveedor de nómina externo que NO está en el contrato. ¿Qué debes hacer?',
          options: [
            'Respetar estrictamente el alcance del contrato (Scope / Rules of Engagement) y no probar sistemas de terceros sin autorización explícita',
            'Explotar también el servidor de nómina para cobrar un bono extra',
            'Publicar las credenciales del proveedor en GitHub',
            'Ignorar la confidencialidad y comentarlo en una cafetería'
          ],
          answer: 0,
          explanation: 'Las pruebas éticas solo son legales dentro del alcance autorizado por escrito; salir de ese perímetro expone a responsabilidades penales.'
        },
        {
          topic: 'Confidencialidad de clientes',
          prompt: 'Como analista SOC Jr., revisas logs donde aparecen datos personales de ejecutivos y descubres un fraude interno en investigación. ¿Cómo manejas esa información?',
          options: [
            'Mantienes estricta confidencialidad, documentas evidencia íntegra y escalas únicamente por los canales autorizados de incidente/legal',
            'Tomas captura con tu celular personal para enviarla a un grupo de amigos',
            'Alertas directamente al sospechoso por mensaje privado',
            'Publicas el caso en tu portafolio público con nombres reales'
          ],
          answer: 0,
          explanation: 'Los profesionales de ciberseguridad tienen acceso privilegiado a información crítica; la integridad ética y confidencialidad son innegociables.'
        },
        {
          topic: 'Uso ético de herramientas ofensivas',
          prompt: 'Aprendiste a usar Nmap, Wireshark y Metasploit en laboratorio. ¿Dónde es legal y ético practicar con estas herramientas?',
          options: [
            'En tus propios entornos virtuales aislados, plataformas de laboratorio autorizadas o redes donde tengas permiso explícito del dueño',
            'Contra la red Wi-Fi de vecinos para probar si sus contraseñas son débiles',
            'Contra páginas gubernamentales solo para ver si tienen puertos abiertos',
            'Desde la red escolar escaneando computadoras de compañeros sin aviso'
          ],
          answer: 0,
          explanation: 'Las mismas herramientas sirven para defender o atacar según la autorización e intención: practica siempre en laboratorios controlados o alcances autorizados.'
        },
        {
          topic: 'Divulgación Coordinada de Vulnerabilidades (CVD)',
          prompt: 'Reportaste una falla seria a una empresa siguiendo su política de Bug Bounty o contacto de seguridad y pidieron 90 días para liberar el parche antes de hacerlo público. ¿Cuál es la postura ética?',
          options: [
            'Respetar la ventana acordada de divulgación coordinada para proteger a los usuarios mientras se corrige la vulnerabilidad',
            'Publicar el exploit completo el día 1 para presionar en redes',
            'Exigir dinero bajo amenaza de filtrar los datos de clientes',
            'Vender el detalle técnico a grupos de ransomware'
          ],
          answer: 0,
          explanation: 'La divulgación coordinada equilibra la transparencia técnica con el tiempo necesario para proteger a millones de usuarios.'
        }
      ]
    },

    c1_m5_cyberseek: {
      id: 'c1_m5_cyberseek',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 5 · ¿Su Futuro Estará en la Ciberseguridad?',
      title: 'Mapa CyberSeek y Certificaciones',
      tag: 'Trayectoria · 8 nodos',
      engine: 'flashcards',
      hudLabel: 'Tarjetas + Quiz',
      timeLimitSec: 270,
      intro: 'Explora roles del mapa CyberSeek (roles alimentadores, nivel inicial, intermedio y avanzado) junto con certificaciones clave de la industria.',
      cards: [
        {
          category: 'CyberSeek · Roles Alimentadores',
          term: 'Networking, Soporte TI y Desarrollo',
          definition: 'Roles base de TI (redes, administración de sistemas, mesa de ayuda e ingeniería de software) que sirven de trampolín natural hacia ciberseguridad.',
          example: 'Un administrador de redes Linux/Cisco ya domina TCP/IP, firewalling y permisos antes de pasar a analista SOC.'
        },
        {
          category: 'CyberSeek · Nivel Inicial',
          term: 'Analista de Ciberseguridad / SOC Tier 1',
          definition: 'Monitorea alertas en el SIEM, realiza triaje inicial, verifica falsos positivos y escala incidentes reales con evidencia.',
          example: 'Investigar una alerta de inicio de sesión anómalo y aislar un host infectado siguiendo el playbook.'
        },
        {
          category: 'CyberSeek · Nivel Intermedio',
          term: 'Pentester / Analista de Vulnerabilidades',
          definition: 'Evalúa sistemas autorizados buscando fallas explotables, valida parches y elabora reportes ejecutivos y técnicos de remediación.',
          example: 'Ejecutar escaneos autenticados y pruebas de caja gris sobre una nueva API antes de pasar a producción.'
        },
        {
          category: 'CyberSeek · Nivel Avanzado',
          term: 'Arquitecto de Seguridad / CISO',
          definition: 'Diseña arquitecturas resilientes (Zero Trust, nube, segmentación) o lidera la estrategia corporativa y gestión de riesgos ante dirección.',
          example: 'Definir la estrategia multianual de cumplimiento ISO 27001 y presupuestos defensivos.'
        },
        {
          category: 'Certificación · Cisco',
          term: 'Cisco CCST Cybersecurity & CyberOps Associate',
          definition: 'Ruta de Cisco para validar fundamentos de seguridad, operaciones SOC, monitoreo de red, análisis de tráfico y respuesta a incidentes.',
          example: 'Completar la serie de 6 cursos en NetAcad preparando el examen CyberOps Associate / CCST.'
        },
        {
          category: 'Certificación · CompTIA',
          term: 'CompTIA Security+ (y CySA+)',
          definition: 'Certificación agnóstica de fabricante ampliamente solicitada para acreditar fundamentos de amenazas, arquitectura, criptografía y gobernanza.',
          example: 'Requisito frecuente en vacantes junior de analista de seguridad y administración segura.'
        },
        {
          category: 'Certificación · (ISC)²',
          term: 'CC (Certified in Cybersecurity) y CISSP',
          definition: 'CC valida entrada profesional a la ciberseguridad; CISSP certifica experiencia comprobada en gestión, arquitectura y gobierno (5+ años).',
          example: 'Un líder técnico o arquitecto busca CISSP tras acumular experiencia verificada en varios dominios.'
        },
        {
          category: 'Marco Laboral · NICE / NIST',
          term: 'NICE Cybersecurity Workforce Framework',
          definition: 'Taxonomía estándar que describe categorías de trabajo, roles, tareas y conocimientos necesarios para alinear formación y vacantes.',
          example: 'CyberSeek usa categorías alineadas con NICE para mostrar rutas de carrera y brechas de talento.'
        }
      ],
      quiz: [
        {
          prompt: '¿Qué muestran los "roles alimentadores" (Feeder Roles) en la herramienta interactiva CyberSeek?',
          options: [
            'Puestos previos de TI como redes, soporte o desarrollo desde los cuales se transiciona hacia carreras en ciberseguridad',
            'Únicamente puestos de alta dirección con 20 años de experiencia',
            'Lista de marcas comerciales de cables Ethernet',
            'Nombres de virus históricos de los años 90'
          ],
          answer: 0,
          explanation: 'La ciberseguridad se construye sobre bases sólidas de redes, sistemas operativos y programación.'
        },
        {
          prompt: 'Si quieres iniciar en operaciones de monitoreo de alertas, análisis de logs y respuesta en un SOC bajo la ruta Cisco, ¿qué certificación especializada apunta directamente a ese perfil?',
          options: ['Cisco CyberOps Associate / CCST Cybersecurity', 'Certificado de diseño gráfico', 'Curso de paquetería básica', 'Licencia de radioaficionado'],
          answer: 0,
          explanation: 'CCST Cybersecurity y CyberOps Associate están diseñados específicamente para analistas de seguridad y operaciones SOC.'
        },
        {
          prompt: '¿Cuál es una diferencia clave entre CompTIA Security+ y CISSP al planear tu trayectoria?',
          options: [
            'Security+ es ideal para nivel inicial/temprano; CISSP exige experiencia laboral comprobada de varios años orientada a gestión y arquitectura',
            'CISSP es solo para estudiantes de primer semestre sin experiencia',
            'Security+ dura 25 años sin renovación y prohíbe trabajar en redes',
            'Ambas evalúan únicamente reparación física de monitores'
          ],
          answer: 0,
          explanation: 'Cada certificación responde a una etapa distinta: primero fundamentos y práctica técnica, luego certificaciones directivas con experiencia verificada.'
        },
        {
          prompt: 'Además del conocimiento técnico de herramientas, ¿qué habilidad blanda resulta decisiva para avanzar en ciberseguridad?',
          options: [
            'Comunicar riesgos técnicos claramente a equipos no técnicos y documentar hallazgos con ética profesional',
            'Trabajar completamente aislado sin hablar con ningún otro departamento',
            'Evitar escribir reportes para no dejar rastro',
            'Memorizar precios de computadoras de memoria'
          ],
          answer: 0,
          explanation: 'Un buen profesional traduce hallazgos complejos en decisiones claras de negocio y colabora entre TI, legal y operación.'
        }
      ]
    },

    c1_m5_reto: {
      id: 'c1_m5_reto',
      courseLabel: 'Curso 1 · Introducción a la Ciberseguridad',
      moduleLabel: 'Curso 1 · Módulo 5 · ¿Su Futuro Estará en la Ciberseguridad?',
      title: 'Escudo Global Curso 1 (M1–M5)',
      tag: 'Reto Final · 8 escenarios',
      engine: 'scenarios',
      hudLabel: 'Reto Final',
      timeLimitSec: 360,
      intro: 'Desafío integrador de los Módulos 1 al 5 del Curso 1: Cubo McCumber, amenazas, protección de datos, defensa organizacional y ética profesional.',
      items: [
        {
          topic: 'M1 · Cubo McCumber',
          prompt: 'Para garantizar que un archivo médico no sea modificado mientras se guarda en un servidor ni al consultarse en pantalla, ¿qué dimensión de los objetivos del Cubo McCumber estás priorizando?',
          options: ['Integridad', 'Obsolescencia', 'Velocidad de reloj', 'Compresión sin pérdida'],
          answer: 0,
          explanation: 'La Integridad garantiza exactitud, confiabilidad y protección contra alteraciones no autorizadas en los 3 estados de los datos.'
        },
        {
          topic: 'M1 · Actores de amenaza',
          prompt: 'Un grupo respaldado con presupuesto estatal mantiene acceso persistente y sigiloso durante meses en una empresa energética para espiar planos de subestaciones. ¿Cómo se le denomina?',
          options: ['Amenaza Persistente Avanzada (APT)', 'Script Kiddie', 'Adware doméstico', 'Sombrero Blanco certificado'],
          answer: 0,
          explanation: 'Las APT combinan financiamiento estatal o altamente organizado, técnicas sofisticadas y persistencia prolongada.'
        },
        {
          topic: 'M2 · Malware y engaño',
          prompt: 'Un empleado recibe una llamada fingiendo ser soporte de TI pidiéndole su código MFA para "arreglar su correo urgente". ¿Qué combinación de ataque sufrió?',
          options: ['Vishing e ingeniería social para eludir MFA', 'Criptojacking en GPU', 'Vulnerabilidad Rowhammer', 'Ataque de tablas arcoíris'],
          answer: 0,
          explanation: 'El vishing utiliza llamadas telefónicas fraudulentas con sentido de urgencia o autoridad para extraer credenciales o códigos MFA.'
        },
        {
          topic: 'M2 · Vulnerabilidades de CPU',
          prompt: '¿Qué tienen en común Spectre y Meltdown frente a un error común en una página web?',
          options: [
            'Explotan optimizaciones de ejecución especulativa a nivel de microarquitectura de hardware (CPU) para filtrar memoria sensible',
            'Solo infectan memorias USB con autorun deshabilitado',
            'Se corrigen simplemente cambiando el fondo de escritorio',
            'Únicamente afectan a sitios creados con HTML estático'
          ],
          answer: 0,
          explanation: 'Son fallas de hardware en procesadores modernos que requieren actualizaciones de microcódigo y mitigaciones en el kernel del sistema operativo.'
        },
        {
          topic: 'M3 · Protección de datos y privacidad',
          prompt: 'Necesitas compartir archivos confidenciales en una laptop Windows compartida y asegurar que si alguien inicia sesión con otra cuenta no pueda abrirlos, además de evitar pérdidas por ransomware. ¿Qué aplicas?',
          options: [
            'Cifrado EFS/BitLocker para confidencialidad local + respaldos 3-2-1 con copia fuera de línea para disponibilidad',
            'Ocultar la carpeta con el atributo "Oculto" de Windows sin contraseña',
            'Guardar todo en la Papelera de reciclaje durante un mes',
            'Subir la carpeta a un foro público comprimida en ZIP sin clave'
          ],
          answer: 0,
          explanation: 'El cifrado protege contra lectura no autorizada y el respaldo aislado permite restaurar datos íntegros tras un secuestro ransomware.'
        },
        {
          topic: 'M4 · Controles organizacionales',
          prompt: 'Tu organización quiere detectar intentos de exploración internos poniendo un servidor falso sin datos reales en la subred y además impedir que salgan RFCs de clientes por correo externo. ¿Qué par implementa?',
          options: [
            'Honeypot (engaño y alerta temprana) + DLP (prevención de fuga de datos)',
            'Hub Ethernet + teclado mecánico',
            'Telnet abierto + servidor FTP anónimo',
            'Scareware + phishing masivo'
          ],
          answer: 0,
          explanation: 'Un honeypot alerta ante cualquier toque porque ningún usuario legítimo debe conectarse a él; DLP inspecciona y bloquea exfiltración de datos sensibles.'
        },
        {
          topic: 'M4 · Pentesting y telemetría',
          prompt: 'Tras completar el reconocimiento y escaneo autorizado en un pentest, ¿qué diferencia a una herramienta de flujo NetFlow frente a una captura completa de paquetes?',
          options: [
            'NetFlow registra estadísticas/metadatos de las conversaciones (IPs, puertos, volumen); la captura completa guarda todo el payload',
            'NetFlow cifra los discos duros y la captura los desfragmenta',
            'Ambos solo funcionan cuando el servidor está apagado',
            'NetFlow reemplaza la necesidad de autorización escrita en pentests'
          ],
          answer: 0,
          explanation: 'NetFlow da visibilidad ágil a gran escala (quién habló con quién y cuánto), complementando las capturas profundas PCAP y logs del SIEM.'
        },
        {
          topic: 'M5 · Ética y carrera profesional',
          prompt: 'En tu primer empleo como analista junior detectas una vulnerabilidad crítica en la app de un cliente durante una prueba autorizada. ¿Cuál es la conducta profesional correcta?',
          options: [
            'Documentar la evidencia mínima necesaria dentro del alcance firmado, proteger el reporte confidencialmente y entregar pasos claros de mitigación',
            'Publicar los datos reales de clientes del cliente en redes sociales ese mismo día',
            'Copiar la base de datos en tu USB personal por si cambias de empleo',
            'Probar atacar a la competencia del cliente sin contrato para comparar'
          ],
          answer: 0,
          explanation: 'Ética, apego al alcance autorizado y confidencialidad de los hallazgos son pilares de toda carrera seria en ciberseguridad.'
        }
      ]
    }
  };

  global.ND_MODULES_C1 = ND_MODULES_C1;
  global.ND_ACTIVITIES = Object.assign(global.ND_ACTIVITIES || {}, C1_ACTIVITIES);
})(window);
