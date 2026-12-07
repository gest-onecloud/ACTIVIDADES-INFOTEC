(function (global) {
  'use strict';

  // Metadatos estructurales del Curso 5 · Defensa de la Red (11 módulos · 36 actividades)
  // Permite que el Tablero en Vivo y los reportes globales registren todos sus IDs sin omisiones.
  const ND_MODULES_C5 = [
    {
      id: 'c5_m1',
      title: 'Curso 5 · Módulo 1 · Comprender la Defensa',
      desc: 'Defensa en profundidad, perímetro y superficies de ataque.',
      activities: [
        { id: 'c5_m1_vocab', title: 'Capas de Defensa en Profundidad', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m1_vocab.html' },
        { id: 'c5_m1_esc', title: 'Arquitectura Defensiva Empresarial', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m1_escenarios.html' },
        { id: 'c5_m1_quiz', title: 'Vectores y Políticas de Defensa', tag: 'Flashcards', tagClass: '', est: '4 min', url: '/curso5/m1_quiz.html' },
      ],
    },
    {
      id: 'c5_m2',
      title: 'Curso 5 · Módulo 2 · Seguridad de Sistemas y Redes',
      desc: 'Endurecimiento de hosts, puertos, servicios y parches.',
      activities: [
        { id: 'c5_m2_ports', title: 'Puertos, Servicios y Protocolos', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m2_puertos.html' },
        { id: 'c5_m2_hardening', title: 'Hardening de Servidores', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m2_hardening.html' },
        { id: 'c5_m2_caso', title: 'Auditoría de Host Expuesto', tag: 'Difícil', tagClass: 'tag-hard', est: '6 min', url: '/curso5/m2_caso.html' },
      ],
    },
    {
      id: 'c5_m3',
      title: 'Curso 5 · Módulo 3 · Protección de Terminales y Firewalls de Host',
      desc: 'HIDS, EDR, firewall personal y control de aplicaciones.',
      activities: [
        { id: 'c5_m3_edr', title: 'Antimalware, HIDS y EDR', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m3_edr.html' },
        { id: 'c5_m3_fw', title: 'Reglas de Firewall en el Host', tag: 'Armar', tagClass: '', est: '5 min', url: '/curso5/m3_hostfw.html' },
        { id: 'c5_m3_esc', title: 'Contención en Endpoint', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m3_escenarios.html' },
      ],
    },
    {
      id: 'c5_m4',
      title: 'Curso 5 · Módulo 4 · Listas de Control de Acceso (ACL)',
      desc: 'ACLs estándar, extendidas, wildcards y ubicación óptima.',
      activities: [
        { id: 'c5_m4_wild', title: 'Constructor de Máscaras Wildcard', tag: 'Armar', tagClass: '', est: '5 min', url: '/curso5/m4_wildcards.html' },
        { id: 'c5_m4_acl', title: 'Diseño de ACL Extendida Cisco', tag: 'Difícil', tagClass: 'tag-hard', est: '6 min', url: '/curso5/m4_acl.html' },
        { id: 'c5_m4_loc', title: 'Ubicación de ACLs en Routers', tag: 'Normal', tagClass: '', est: '4 min', url: '/curso5/m4_ubicacion.html' },
      ],
    },
    {
      id: 'c5_m5',
      title: 'Curso 5 · Módulo 5 · Firewalls Perimetrales y Sistemas IPS',
      desc: 'Inspección con estado, NGFW, zonas, IDS vs IPS y firmas.',
      activities: [
        { id: 'c5_m5_tipos', title: 'Tipos de Firewall y Modos IPS', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m5_tipos.html' },
        { id: 'c5_m5_zpf', title: 'Zonas Inside, Outside y DMZ', tag: 'Armar', tagClass: '', est: '5 min', url: '/curso5/m5_zonas.html' },
        { id: 'c5_m5_ips', title: 'Afinación de Firmas IPS', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m5_ips.html' },
      ],
    },
    {
      id: 'c5_m6',
      title: 'Curso 5 · Módulo 6 · Seguridad de Nube y Virtualización',
      desc: 'IaaS/PaaS/SaaS, responsabilidad compartida, contenedores e hipervisores.',
      activities: [
        { id: 'c5_m6_resp', title: 'Matriz de Responsabilidad Compartida', tag: 'Armar', tagClass: '', est: '5 min', url: '/curso5/m6_responsabilidad.html' },
        { id: 'c5_m6_virt', title: 'Hipervisores, VMs y Contenedores', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m6_virtual.html' },
        { id: 'c5_m6_cloud', title: 'Seguridad IAM y Buckets Cloud', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m6_escenarios.html' },
      ],
    },
    {
      id: 'c5_m7',
      title: 'Curso 5 · Módulo 7 · Criptografía e Infraestructura PKI',
      desc: 'AES, RSA, ECC, SHA-256, firmas digitales, CA y certificados X.509.',
      activities: [
        { id: 'c5_m7_algos', title: 'Cifrado Simétrico, Asimétrico y Hashing', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m7_algoritmos.html' },
        { id: 'c5_m7_pki', title: 'Flujo de Certificados y Revocación', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m7_pki.html' },
        { id: 'c5_m7_firma', title: 'Integridad, Autenticidad y No Repudio', tag: 'Difícil', tagClass: 'tag-hard', est: '5 min', url: '/curso5/m7_firma.html' },
      ],
    },
    {
      id: 'c5_m8',
      title: 'Curso 5 · Módulo 8 · Tecnologías VPN y Acceso Remoto',
      desc: 'IPsec (AH/ESP, IKE), SSL/TLS VPN, Site-to-Site y acceso remoto.',
      activities: [
        { id: 'c5_m8_ipsec', title: 'Arquitectura IPsec y Protocolos', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m8_ipsec.html' },
        { id: 'c5_m8_vpn', title: 'Site-to-Site vs Remote Access VPN', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m8_vpn.html' },
        { id: 'c5_m8_zero', title: 'De VPN Tradicional a Zero Trust', tag: 'Flashcards', tagClass: '', est: '4 min', url: '/curso5/m8_ztna.html' },
      ],
    },
    {
      id: 'c5_m9',
      title: 'Curso 5 · Módulo 9 · Seguridad Inalámbrica y Control NAC',
      desc: 'WPA2/WPA3, 802.1X, RADIUS, TACACS+, AAA y postura de acceso.',
      activities: [
        { id: 'c5_m9_wifi', title: 'Estándares WPA2, WPA3 y Ataques Wi-Fi', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m9_wifi.html' },
        { id: 'c5_m9_aaa', title: 'AAA: RADIUS vs TACACS+', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m9_aaa.html' },
        { id: 'c5_m9_8021x', title: 'Flujo 802.1X (Suplicante, Autenticador, AS)', tag: 'Armar', tagClass: '', est: '5 min', url: '/curso5/m9_8021x.html' },
        { id: 'c5_m9_nac', title: 'Control de Acceso a la Red (NAC)', tag: 'Normal', tagClass: '', est: '4 min', url: '/curso5/m9_nac.html' },
      ],
    },
    {
      id: 'c5_m10',
      title: 'Curso 5 · Módulo 10 · Datos de Seguridad, Logs y SIEM',
      desc: 'Syslog, NTP, NetFlow, PCAP, SNMP y correlación SIEM.',
      activities: [
        { id: 'c5_m10_tele', title: 'Fuentes de Telemetría de Seguridad', tag: 'Relaciona', tagClass: '', est: '4 min', url: '/curso5/m10_telemetria.html' },
        { id: 'c5_m10_ntp', title: 'Sincronización NTP y Severidades Syslog', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m10_ntp.html' },
        { id: 'c5_m10_siem', title: 'Normalización y Correlación en SIEM', tag: 'Difícil', tagClass: 'tag-hard', est: '6 min', url: '/curso5/m10_siem.html' },
        { id: 'c5_m10_pcap', title: 'Inspector de Flujos y Paquetes', tag: 'Arcade', tagClass: 'tag-game', est: '4 min', url: '/curso5/m10_pcap.html' },
      ],
    },
    {
      id: 'c5_m11',
      title: 'Curso 5 · Módulo 11 · Evaluación de Alertas y Respuesta Inicial',
      desc: 'Triaje SOC, falsos positivos/negativos, playbooks y escalamiento.',
      activities: [
        { id: 'c5_m11_triaje', title: 'Matriz de Clasificación de Alertas', tag: 'Normal', tagClass: '', est: '5 min', url: '/curso5/m11_triaje.html' },
        { id: 'c5_m11_soc', title: 'Escalamiento Tier 1 a Tier 2', tag: 'Difícil', tagClass: 'tag-hard', est: '6 min', url: '/curso5/m11_soc.html' },
        { id: 'c5_m11_play', title: 'Secuencia de Playbook Inicial', tag: 'Armar', tagClass: '', est: '5 min', url: '/curso5/m11_playbook.html' },
        { id: 'c5_m11_repaso', title: 'Simulador Integrador Defensa de la Red', tag: 'Súper', tagClass: 'tag-super', est: '7 min', url: '/curso5/m11_final.html' },
      ],
    },
  ];

  global.ND_MODULES_C5 = ND_MODULES_C5;
})(window);
