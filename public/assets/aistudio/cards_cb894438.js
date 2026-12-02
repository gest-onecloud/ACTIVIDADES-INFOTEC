const CARDS = [
  // Introducción y fundamentos
  {q:"¿Qué es la confidencialidad en la tríada CIA?", opts:["Que solo quien debe ver la información la vea","Que la información no se altere","Que el sistema esté disponible","Que se registre todo"], correct:0, why:"Confidencialidad significa que la información solo es accesible para personas autorizadas.", mod:"Introducción"},
  {q:"¿Cuál es el puerto estándar de HTTPS?", opts:["80","443","22","53"], correct:1, why:"HTTPS usa el puerto 443. HTTP usa el 80.", mod:"Fundamentos de redes"},
  {q:"¿Qué hace un firewall?", opts:["Filtra tráfico según reglas","Cifra todo el tráfico","Reemplaza al antivirus","Guarda copias de seguridad"], correct:0, why:"Un firewall filtra el tráfico de red según reglas de IP, puerto y protocolo.", mod:"Firewalls y ACL"},
  {q:"¿Qué es un ataque de phishing?", opts:["Robar contraseñas con correos falsos","Inundar un servidor con tráfico","Modificar un archivo de sistema","Escanear puertos"], correct:0, why:"El phishing engaña a la víctima para que entregue datos sensibles, normalmente por correo o mensaje.", mod:"Ingeniería social"},
  {q:"¿Qué algoritmo se considera seguro hoy para cifrado simétrico?", opts:["DES","3DES","AES","RC4"], correct:2, why:"AES es el estándar actual. DES, 3DES y RC4 están obsoletos o débiles.", mod:"Criptografía"},
  {q:"¿Qué es un falso positivo en un IDS?", opts:["Una alerta de un ataque real","Una alerta de algo que no es ataque","Un ataque que no se detectó","Tráfico normal ignorado"], correct:1, why:"Falso positivo es cuando el sistema alerta de algo que en realidad no es una amenaza.", mod:"Evaluación de alertas"},
  {q:"¿Qué protocolo sincroniza la hora de los dispositivos?", opts:["DNS","NTP","SMTP","DHCP"], correct:1, why:"NTP (Network Time Protocol) sincroniza los relojes. Es clave para correlacionar logs.", mod:"Tecnologías y protocolos"},
  {q:"¿Qué es el principio de mínimo privilegio?", opts:["Dar todos los permisos posibles","Dar solo los permisos necesarios","No dar permisos","Dar permisos de administrador a todos"], correct:1, why:"Cada usuario o proceso debe tener solo los permisos mínimos para hacer su trabajo.", mod:"Control de acceso"},
  {q:"¿Qué hace una VPN?", opts:["Crea un túnel cifrado entre dos puntos","Bloquea todo el tráfico","Reemplaza al firewall","Acelera la red"], correct:0, why:"Una VPN crea un túnel cifrado para que el tráfico viaje de forma segura por redes no confiables.", mod:"Seguridad en redes"},
  {q:"¿Qué es un rootkit?", opts:["Un tipo de malware que se oculta en el sistema","Un antivirus","Un firewall","Un tipo de cifrado"], correct:0, why:"Un rootkit se oculta en el sistema operativo para mantener acceso y esconder su presencia.", mod:"Malware"},
  // Más tarjetas (se pueden expandir a 400)
  {q:"¿Qué puerto usa SSH?", opts:["21","22","23","25"], correct:1, why:"SSH usa el puerto 22. Telnet usa el 23 (inseguro).", mod:"Fundamentos de redes"},
  {q:"¿Qué es un ataque de fuerza bruta?", opts:["Probar muchas contraseñas hasta acertar","Enviar un correo falso","Modificar un certificado","Inundar con pings"], correct:0, why:"Fuerza bruta prueba combinaciones de contraseñas o claves hasta encontrar la correcta.", mod:"Amenazas y ataques"},
  {q:"¿Qué es el hashing?", opts:["Cifrar y descifrar con la misma clave","Generar un resumen fijo de datos","Traducir nombres a IPs","Filtrar tráfico"], correct:1, why:"Un hash genera una huella de tamaño fijo. No se puede revertir fácilmente.", mod:"Criptografía"},
  {q:"¿Qué es un SIEM?", opts:["Sistema que centraliza y correlaciona logs","Un tipo de firewall","Un antivirus","Un protocolo de correo"], correct:0, why:"SIEM recopila, normaliza y correlaciona eventos de seguridad de múltiples fuentes.", mod:"Datos de seguridad"},
  {q:"¿Qué es el modelo Zero Trust?", opts:["Confiar en todo lo interno","Nunca confiar, siempre verificar","Solo confiar en la VPN","No usar contraseñas"], correct:1, why:"Zero Trust asume que nada es confiable por defecto, ni dentro ni fuera de la red.", mod:"Seguridad en redes"},
  {q:"¿Qué hace un certificado digital?", opts:["Vincula una clave pública con una identidad","Cifra el disco duro","Bloquea puertos","Guarda contraseñas"], correct:0, why:"Un certificado digital, emitido por una CA, vincula una clave pública con la identidad del dueño.", mod:"Criptografía"},
  {q:"¿Qué es un ataque DDoS?", opts:["Inundar un servicio con tráfico para tumbarlo","Robar contraseñas","Modificar un archivo","Enviar spam"], correct:0, why:"DDoS busca agotar los recursos de un servicio para que deje de estar disponible.", mod:"Amenazas y ataques"},
  {q:"¿Qué es la ingeniería social?", opts:["Manipular a personas para que den información","Atacar un servidor con código","Cifrar un disco","Configurar un firewall"], correct:0, why:"La ingeniería social explota la confianza humana en lugar de vulnerabilidades técnicas.", mod:"Ingeniería social"},
  {q:"¿Qué es un HIDS?", opts:["Detección de intrusos en el host","Detección de intrusos en la red","Un tipo de cifrado","Un protocolo de tiempo"], correct:0, why:"HIDS monitorea el host (archivos, procesos, logs). NIDS monitorea la red.", mod:"Evaluación de alertas"},
  {q:"¿Qué es NetFlow?", opts:["Protocolo que resume flujos de red","Un tipo de malware","Un certificado","Un ataque"], correct:0, why:"NetFlow registra metadatos de flujos (IPs, puertos, volumen) sin guardar el contenido completo.", mod:"Datos de seguridad"}
];

// Expandir con variaciones para llegar cerca de 400 (en producción se cargan más)

window.ALL_CARDS = CARDS;
