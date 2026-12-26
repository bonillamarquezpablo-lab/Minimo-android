(() => {
  "use strict";
  const DB_NAME = "elsn-game-session-reports";
  const DB_VERSION = 1;
  const STORE = "sessions";
  const RECOVERY_STORAGE_KEY = "elsn-game-session-recovery-v1";
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  const finite = value => value !== null && value !== undefined && value !== "" &&
    typeof value !== "boolean" && Number.isFinite(Number(value)) ? Number(value) : null;
  const fmt = (value, digits = 1) => finite(value) === null ? "—" :
    Number(value).toLocaleString("es-ES", { maximumFractionDigits: digits });
  const fmtMs = value => finite(value) === null ? "Sin medir" : fmt(value, 1) + " ms";
  const median = values => {
    const sorted = values.map(finite).filter(value => value !== null).sort((a,b) => a-b);
    if (!sorted.length) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid-1] + sorted[mid]) / 2;
  };
  const valuesAt = (samples, path) => samples.map(sample => {
    let value = sample;
    for (const key of path.split(".")) value = value && value[key];
    return finite(value);
  }).filter(value => value !== null);
  const niceDate = value => value ? new Date(value).toLocaleString("es-ES", {
    dateStyle:"medium", timeStyle:"short"
  }) : "Fecha no disponible";
  const groups = [
    { id:"performance", label:"Rendimiento", hint:"Comprueba si el juego se atasca o pierde fluidez.",
      description:"Mediciones en directo, historial, FPS, memoria y GPU.",
      sections:[["telemetria","Evolución"]] },
    { id:"world", label:"Mundo y gráficos", hint:"Revisa el mundo, las islas y su aspecto.",
      description:"Terreno, estructuras, objetos, agua, luz y comparaciones visuales.",
      sections:[["mundo","Revisión 3D"],["radar","Islas"]] },
    { id:"people", label:"Personajes y fauna", hint:"Comprueba cómo se comportan los seres del mundo.",
      description:"Patrullas, animales, diálogos, estado y memoria de los personajes.",
      sections:[["patrulla-exploradores","Patrulla"],["inteligencia-npc","Personajes"]] },
    { id:"tests", label:"Pruebas", hint:"Ejecuta comprobaciones cuando quieras revisar un cambio.",
      description:"Pruebas automáticas, progreso, resultados e imágenes de evidencia.",
      sections:[["control","Pruebas automáticas"]] }
  ];
  let activePage = 0;
  let latestReport = null;
  let latestPatrolIntelligence = null;
  let latestPatrolRaw = null;
  let deck = null;
  let tabButtons = [];

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function legacyReportPage() {
    const page = node("section","workbench-page workbench-home-page");
    page.id = "wb-legacy-report";
    page.setAttribute("aria-labelledby","wbHomeTitle");
    page.innerHTML = `
      <section class="wb-welcome">
        <div class="wb-welcome-copy">
          <div class="workbench-kicker">EL SIN NOMBRE · CENTRO DE INSPECCIÓN</div>
          <h2 id="wbHomeTitle">Resumen del juego</h2>
          <p>Primero verás cómo terminó tu última partida. Después puedes abrir cualquier revisión.</p>
        </div>
        <div class="wb-home-quick-status" id="wbReportState" role="status" aria-live="polite">
          <span class="wb-status-orbit" aria-hidden="true"></span>
          <span>Buscando el último informe de tu partida…</span>
        </div>
      </section>

      <section class="wb-latest-section" aria-labelledby="wbLatestTitle">
        <div class="wb-section-title wb-latest-heading">
          <div><span class="wb-card-eyebrow">MEMORIA DEL CENTRO</span><h3 id="wbLatestTitle">Tu última partida</h3></div>
          <div class="workbench-report-actions">
            <button class="wb-button" id="wbReportRefresh" type="button">Actualizar</button>
            <button class="wb-button" id="wbReportCopy" type="button" disabled>Copiar informe</button>
            <button class="wb-button" id="wbReportExport" type="button" disabled>Guardar informe</button>
          </div>
        </div>
        <article class="wb-report-card wb-quick-read" id="wbQuickRead">
          <div class="wb-card-eyebrow">RESUMEN EN LENGUAJE CLARO</div>
          <h3 id="wbQuickReadTitle">Esperando datos de la partida</h3>
          <p id="wbQuickReadBody">Aquí verás qué ha pasado, dónde mirar y cuál es el primer paso para corregirlo.</p>
          <p class="wb-report-meta" id="wbReportMeta">Todavía no hay una sesión cargada en este navegador.</p>
        </article>
        <div class="wb-report-metrics" id="wbReportMetrics">
          <article class="wb-stat"><span>FPS medios</span><strong>—</strong><small>Esperando informe</small></article>
          <article class="wb-stat"><span>FPS mínimos</span><strong>—</strong><small>Esperando informe</small></article>
          <article class="wb-stat"><span>Fluidez</span><strong>—</strong><small>Esperando informe</small></article>
        </div>
        <section class="wb-report-card wb-diagnosis-panel" id="wbReportDiagnosis" aria-live="polite">
          <div class="wb-diagnosis-header">
            <div><div class="wb-card-eyebrow">DIAGNÓSTICO CLARO</div><h3 id="wbDiagnosisHeadline">Esperando las mediciones</h3><p id="wbDiagnosisExplanation">Al terminar una partida aparecerán aquí las pistas para encontrar los problemas.</p></div>
            <span class="wb-diagnosis-confidence" id="wbDiagnosisConfidence">Sin datos</span>
          </div>
          <div class="wb-diagnosis-facts" id="wbDiagnosisFacts"></div>
          <div class="wb-diagnosis-columns">
            <section class="wb-diagnosis-subcard"><h4>Qué parte consume más tiempo</h4><div id="wbDiagnosisStages"><p>Esperando lecturas.</p></div></section>
            <section class="wb-diagnosis-subcard"><h4>Cuándo se notaron los bajones</h4><div id="wbDiagnosisMoments"><p>Esperando lecturas.</p></div></section>
          </div>
          <div class="wb-diagnosis-action" id="wbDiagnosisAction"><strong>Primer paso recomendado</strong><p>Esperando el análisis de la partida.</p></div>
          <details class="wb-diagnosis-extra"><summary>Ver pruebas, errores y datos que faltan</summary><div id="wbDiagnosisEvidence"><p>Las mediciones detalladas aparecerán aquí.</p></div></details>
        </section>
        <section id="wbIncidentQueue" class="wb-incident-queue wb-incident-queue-primary" aria-live="polite">
          <p class="wb-incident-muted">Esperando el análisis estructurado de incidencias…</p>
        </section>
        <details class="wb-report-full" id="wbReportMore">
          <summary>Abrir todas las comprobaciones y herramientas avanzadas</summary>
          <p>Este historial pertenece a este navegador y perfil. Para reunir partidas de otros dispositivos, importa aquí su informe JSON.</p>
          <div class="wb-report-grid">
            <article class="wb-report-card wb-report-primary" id="wbReportVerdict">
              <div class="wb-card-eyebrow">LECTURA PRINCIPAL</div><h3>Esperando datos</h3>
              <p>El informe aparecerá aquí con una explicación en lenguaje normal.</p>
            </article>
            <article class="wb-report-card" id="wbReportDevice">
              <div class="wb-card-eyebrow">DISPOSITIVO Y MOTOR</div><h3>Entorno de ejecución</h3>
              <p>La GPU y el backend se mostrarán cuando estén disponibles.</p>
            </article>
            <article class="wb-report-card" id="wbReportIntegrity">
              <div class="wb-card-eyebrow">CALIDAD DEL INFORME</div><h3>Comprobando cobertura</h3>
              <p>Se distinguirán las mediciones ausentes de los valores cero.</p>
            </article>
          </div>
          <section class="wb-report-card wb-report-specialists" id="wbReportSpecialists">
            <div class="wb-card-eyebrow">INTELIGENCIA AUTÓNOMA · CUATRO ESPECIALISTAS</div>
            <h3>Lo que han descubierto nuestros especialistas</h3>
            <p>Revisan la partida, reúnen pruebas y recuerdan los resultados para comparar futuras sesiones. No cambian el mundo ni reducen la calidad gráfica por su cuenta.</p>
            <div id="wbSpecialistSummary" class="wb-specialist-summary">Preparando análisis…</div>
            <div id="wbSpecialistCards" class="wb-specialist-grid"><p>Esperando los datos de la partida.</p></div>
          </section>
          <section class="wb-report-card wb-patrol-report" id="wbPatrolReport">
            <div class="wb-card-eyebrow">PATRULLA AUTÓNOMA · 13 ISLAS</div>
            <h3>Último recorrido independiente</h3>
            <p id="wbPatrolMeta">Consultando el último recorrido publicado…</p>
            <div id="wbPatrolSummary" class="wb-patrol-summary"></div>
            <div id="wbPatrolAgents" class="wb-patrol-agents"><p>Buscando observaciones.</p></div>
            <div id="wbPatrolCautions" class="wb-patrol-cautions"></div>
            <p><a href="https://github.com/bonillamarquezpablo-lab/Minimo-android/actions/workflows/explorer-patrol.yml" target="_blank" rel="noopener noreferrer">Abrir o ejecutar la patrulla completa</a></p>
          </section>
          <section class="wb-report-card">
            <div class="wb-card-eyebrow">ANÁLISIS CRUZADO</div><h3>Relaciones entre posibles causas</h3>
            <div id="wbReportCorrelations" class="wb-action-list"><p>Esperando mediciones.</p></div>
          </section>
          <div class="wb-report-columns">
            <section class="wb-report-card" id="wbReportWorld">
              <div class="wb-card-eyebrow">EVIDENCIA DEL MUNDO 3D</div><h3>Geometría, físicas y objetos</h3>
              <p>Al terminar normalmente, el informe incorpora una inspección acotada del mundo. Si la página se interrumpe, se conserva la recuperación ligera y se indica que el inventario final no pudo capturarse.</p>
            </section>
            <section class="wb-report-card" id="wbReportComparison">
              <div class="wb-card-eyebrow">EVOLUCIÓN ENTRE PARTIDAS</div><h3>Comparación con la sesión anterior</h3>
              <p>Se necesitan dos informes completos del mismo navegador para comparar.</p>
            </section>
          </div>
          <div class="wb-report-columns">
            <section class="wb-report-card">
              <div class="wb-card-eyebrow">PLAN DE REPARACIÓN</div><h3>Qué debemos revisar primero</h3>
              <div id="wbReportActions" class="wb-action-list"><p>Esperando informe.</p></div>
            </section>
            <section class="wb-report-card">
              <div class="wb-card-eyebrow">PISTAS TÉCNICAS EXPLICADAS</div><h3>Qué puede estar ocurriendo</h3>
              <div id="wbReportFindings" class="wb-action-list"><p>Esperando informe.</p></div>
            </section>
          </div>
          <details class="wb-technical-details">
            <summary>Ver datos originales y mediciones avanzadas</summary>
            <p>Los valores que no se pudieron medir permanecen como «sin medir»; no se convierten en ceros.</p>
            <pre id="wbReportJson">Todavía no hay un informe cargado.</pre>
          </details>
          <div class="workbench-report-actions">
            <button class="wb-button" id="wbReportExportFull" type="button" disabled>Descargar todos los datos</button>
            <label class="wb-button wb-file-button" for="wbReportImport">Importar informe</label>
            <input id="wbReportImport" type="file" accept=".json,application/json" hidden>
          </div>
        </details>
      </section>

      <section class="wb-mode-section" aria-labelledby="wbModesTitle">
        <div class="wb-section-title">
          <div><span class="wb-card-eyebrow">ELIGE UNA HERRAMIENTA</span><h3 id="wbModesTitle">Empezar por una tarea</h3></div>
          <span class="wb-section-note">4 áreas · todas las herramientas conectadas</span>
        </div>
        <div class="wb-mode-grid">
          <button class="wb-mode-card wb-mode-performance" type="button" data-open-page="1">
            <span class="wb-mode-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M6 27h8l5-14 9 25 6-16h8" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 7h32v34H8z" stroke="currentColor" stroke-opacity=".25" stroke-width="1.5" stroke-dasharray="3 4"/></svg></span>
            <span class="wb-mode-copy"><strong>¿Va fluido?</strong><small>Mide FPS, encuentra tirones y revisa la memoria.</small></span>
            <span class="wb-mode-action">Medir rendimiento <span aria-hidden="true">→</span></span>
          </button>
          <button class="wb-mode-card wb-mode-world" type="button" data-open-page="2">
            <span class="wb-mode-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="m24 5 17 10v18L24 43 7 33V15L24 5Z" stroke="currentColor" stroke-width="2.5"/><path d="m7 15 17 10 17-10M24 25v18M16 10l17 10M32 10 15 20" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></span>
            <span class="wb-mode-copy"><strong>¿Cómo está el mundo?</strong><small>Revisa terreno, estructuras, islas, agua, luz y aspecto visual.</small></span>
            <span class="wb-mode-action">Revisar el mundo <span aria-hidden="true">→</span></span>
          </button>
          <button class="wb-mode-card wb-mode-people" type="button" data-open-page="3" data-open-subview="patrulla-exploradores">
            <span class="wb-mode-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><circle cx="17" cy="16" r="7" stroke="currentColor" stroke-width="2.5"/><circle cx="34" cy="19" r="5" stroke="currentColor" stroke-width="2.5"/><path d="M4 40c1-8 5-12 13-12s12 4 13 12M29 31c7-2 13 1 15 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></span>
            <span class="wb-mode-copy"><strong>¿Funcionan personajes y animales?</strong><small>Consulta patrullas, fauna, diálogos y memoria de los NPC.</small></span>
            <span class="wb-mode-action">Ver personajes <span aria-hidden="true">→</span></span>
          </button>
          <button class="wb-mode-card wb-mode-tests" type="button" data-open-page="4">
            <span class="wb-mode-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M15 7h18M18 7v11L7 37a4 4 0 0 0 4 6h22a4 4 0 0 0 4-6L26 18V7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 32h20M18 26h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></span>
            <span class="wb-mode-copy"><strong>¿Quieres comprobar un cambio?</strong><small>Ejecuta pruebas y revisa sus resultados y capturas.</small></span>
            <span class="wb-mode-action">Abrir pruebas <span aria-hidden="true">→</span></span>
          </button>
        </div>
      </section>`;
    return page;
  }

  function reportPage() {
    const page=node("section","workbench-page workbench-home-page wb-five-dashboard");
    page.id="workbench-home";
    page.innerHTML=`
      <section class="wb-inspector-cover" id="wbInspectorHome" aria-label="Inicio del Centro de Inspección">
        <svg class="wb-inspector-cartography" viewBox="0 0 900 1200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g fill="none" stroke="currentColor" stroke-width="1">
            <path d="M-40 185C105 102 146 245 260 195s145-104 236-37 122 42 195-5 138-24 250 42"/>
            <path d="M-55 220C95 130 155 284 270 226s143-99 224-35 122 46 197-1 135-23 255 40"/>
            <path d="M-45 258C104 169 165 320 286 263s140-92 216-31 125 46 202 4 131-21 245 37"/>
            <path d="M-60 702c104-72 153-5 228-38s99-143 184-107 100 118 188 85 145-110 246-50 120 22 192-6"/>
            <path d="M-50 740c113-76 163-8 238-41s102-139 180-104 106 120 190 90 143-108 241-51 123 26 193-3"/>
            <path d="M-35 780c112-77 165-9 244-43s105-133 179-101 110 119 193 91 142-106 238-51 125 28 191 0"/>
            <path d="M-45 1000c120-66 177 5 256-37s104-130 195-89 109 105 190 68 136-101 235-41 133 29 188-5"/>
          </g>
          <g fill="none" stroke="currentColor" stroke-width="1.2">
            <path d="M520-20c-18 110 55 142 30 242s-93 99-78 190 96 114 61 203-106 110-71 195 104 119 66 221-87 133-50 223"/>
            <path d="M553-20c-16 108 57 143 31 246s-91 98-76 188 94 113 59 203-105 109-70 193 103 118 65 218-86 132-49 222"/>
            <path d="M589-20c-14 110 58 146 32 251s-88 97-73 185 92 113 57 202-103 108-68 191 101 116 63 214-84 131-47 219"/>
          </g>
        </svg>
        <header class="wb-inspector-cover-heading">
          <div class="wb-cover-rule" aria-hidden="true"><i></i><b>✧</b><i></i></div>
          <h2>CENTRO DE INSPECCIÓN</h2>
          <div class="wb-cover-rule wb-cover-rule-bottom" aria-hidden="true"><i></i><b>✧</b><i></i></div>
        </header>

        <nav class="wb-cover-primary" aria-label="Apartados principales">
          <button class="wb-cover-card wb-cover-card-game" id="wbTabButtonPartida" type="button" data-wb-tab="partida" aria-controls="wbTabPartida" aria-pressed="false">
            <span class="wb-cover-card-ornament" aria-hidden="true"></span>
            <svg class="wb-cover-card-icon wb-cover-compass" viewBox="0 0 180 180" aria-hidden="true">
              <circle cx="90" cy="90" r="73"/><circle cx="90" cy="90" r="63"/><circle cx="90" cy="90" r="48"/><circle cx="90" cy="90" r="15"/>
              <path d="M90 8v28M90 144v28M8 90h28M144 90h28M31 31l20 20M129 129l20 20M149 31l-20 20M51 129l-20 20"/>
              <path d="m90 19 8 25-8 12-8-12 8-25ZM90 161l-8-25 8-12 8 12-8 25ZM19 90l25-8 12 8-12 8-25-8ZM161 90l-25 8-12-8 12-8 25 8Z"/>
              <path d="m90 52 13 38-13 38-13-38 13-38Z M52 90l38-13 38 13-38 13-38-13Z"/>
              <path d="M90 58 99 90 90 122 81 90Z" class="wb-compass-needle"/>
              <path d="M66 66 114 114M114 66 66 114M90 34v12M90 134v12M34 90h12M134 90h12"/>
              <circle cx="90" cy="90" r="4"/>
            </svg>
            <span class="wb-cover-card-divider" aria-hidden="true"></span>
            <span class="wb-cover-card-label">PARTIDA</span>
            <span class="wb-cover-card-subtitle">Prueba el mundo en directo</span>
          </button>

          <button class="wb-cover-card wb-cover-card-report" id="wbTabButtonInforme" type="button" data-wb-tab="informe" aria-controls="wbTabInforme" aria-pressed="false">
            <span class="wb-cover-card-ornament" aria-hidden="true"></span>
            <svg class="wb-cover-card-icon wb-cover-chart" viewBox="0 0 180 180" aria-hidden="true">
              <path d="M28 25v126h126M36 135h28V99H36zM78 135h28V76H78zM120 135h28V52h-28z"/>
              <path d="m40 82 37-34 25 18 42-43M126 23h18v18"/>
              <path d="M51 28v107M79 28v107M107 28v107M135 28v107" class="wb-chart-grid"/>
            </svg>
            <span class="wb-cover-card-divider" aria-hidden="true"></span>
            <span class="wb-cover-card-label">INFORME</span>
            <span class="wb-cover-card-subtitle">Resultados y diagnóstico</span>
          </button>

          <button class="wb-cover-card wb-cover-card-captures" id="wbTabButtonCapturas" type="button" data-wb-tab="capturas" aria-controls="wbTabCapturas" aria-pressed="false">
            <span class="wb-cover-card-ornament" aria-hidden="true"></span>
            <svg class="wb-cover-card-icon wb-cover-aperture" viewBox="0 0 180 180" aria-hidden="true">
              <circle cx="90" cy="90" r="55"/><circle cx="90" cy="90" r="38"/>
              <path d="M90 21v19M90 140v19M21 90h19M140 90h19M41 41l14 14M125 125l14 14M139 41l-14 14M55 125l-14 14"/>
              <path d="m90 46 17 30-17 30-17-30 17-30ZM134 76l-34 5-18 29 34-4 18-30ZM118 130l-14-32-35-4 14 32 35 4Z"/>
              <circle cx="90" cy="90" r="7"/>
              <path d="M54 26h-22v22M126 26h22v22M54 154H32v-22M126 154h22v-22"/>
            </svg>
            <span class="wb-cover-card-divider" aria-hidden="true"></span>
            <span class="wb-cover-card-label">CAPTURAS</span>
            <span class="wb-cover-card-subtitle">Antes y después del mundo</span>
          </button>
        </nav>

        <details class="wb-cover-tools">
          <summary><span>MÁS HERRAMIENTAS</span><i aria-hidden="true"></i></summary>
          <div class="wb-cover-tools-content">
            <p>Abre las herramientas avanzadas de mundo, personajes, fauna, rendimiento y pruebas automáticas.</p>
            <div class="wb-cover-tool-shortcuts">
              <button type="button" data-wb-open-group="world">Mundo 3D <span>↗</span></button>
              <button type="button" data-wb-open-group="people">Personajes y fauna <span>↗</span></button>
              <button type="button" data-wb-open-group="tests">Pruebas automáticas <span>↗</span></button>
            </div>
            <button class="wb-cover-open-tools" id="wbTabButtonHerramientas" type="button" data-wb-tab="herramientas" aria-controls="wbTabHerramientas" aria-pressed="false">Abrir todas las herramientas <span>→</span></button>
          </div>
        </details>

        <button class="wb-cover-history" id="wbTabButtonHistoria" type="button" data-wb-tab="historia" aria-controls="wbTabHistoria" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.64 6.36M3 4v7h7M12 7v5l3 2"/></svg>
          <span>Historia y actualizaciones</span>
        </button>
      </section>
      <section class="wb-primary-panel" id="wbTabPartida" role="tabpanel" aria-labelledby="wbTabButtonPartida" data-wb-panel="partida">
        <div class="wb-panel-nav-actions"><button class="wb-back-home" type="button" data-wb-home><span aria-hidden="true">←</span> Volver al centro</button><a class="wb-open-installed-game" data-wb-open-installed-app href="https://bonillamarquezpablo-lab.github.io/Minimo-android/" aria-label="Abrir EL SIN NOMBRE en la aplicación instalada">▶ Abrir juego instalado</a></div>
        <div class="wb-pane-intro"><span class="wb-pane-kicker">PRUEBA EN VIVO</span><h3>Partida y medición</h3><p>Abre el juego, registra los tirones y termina para guardar el informe.</p></div>
        <div id="wbGameSessionSlot"></div>
      </section>
      <section class="wb-primary-panel" id="wbTabInforme" role="tabpanel" aria-labelledby="wbTabButtonInforme" data-wb-panel="informe" hidden>
        <div class="wb-panel-nav-actions"><button class="wb-back-home" type="button" data-wb-home><span aria-hidden="true">←</span> Volver al centro</button><a class="wb-open-installed-game" data-wb-open-installed-app href="https://bonillamarquezpablo-lab.github.io/Minimo-android/" aria-label="Abrir EL SIN NOMBRE en la aplicación instalada">▶ Abrir juego instalado</a></div>
        <div class="wb-pane-intro"><span class="wb-pane-kicker">INFORME DE LA SESIÓN MEDIDA</span><h3>Informe de tu partida del Inspector</h3><p>Resumen, incidencias y métricas de la última partida medida.</p></div>
        <section class="wb-live-session-report" id="wbLiveSessionReport" aria-live="polite">
          <div class="wb-live-report-state" id="wbLiveReportState">Todavía no hay una sesión finalizada desde este Inspector.</div>
          <div class="wb-live-report-content" id="wbLiveReportContent"></div>
          <div class="wb-live-report-actions"><button class="wb-button" id="wbLiveReportExport" type="button" disabled>Exportar informe completo</button></div>
        </section>
        <details class="wb-archived-reports">
          <summary>Historial anterior e informes importados</summary>
          <p>Este archivo conserva los informes registrados previamente por el juego o importados. No sustituye al informe de la partida medida desde este Inspector.</p>
          <div id="wbReportArchiveSlot"></div>
        </details>
      </section>
      <section class="wb-primary-panel" id="wbTabCapturas" role="tabpanel" aria-labelledby="wbTabButtonCapturas" data-wb-panel="capturas" hidden>
        <div class="wb-panel-nav-actions"><button class="wb-back-home" type="button" data-wb-home><span aria-hidden="true">←</span> Volver al centro</button><a class="wb-open-installed-game" data-wb-open-installed-app href="https://bonillamarquezpablo-lab.github.io/Minimo-android/" aria-label="Abrir EL SIN NOMBRE en la aplicación instalada">▶ Abrir juego instalado</a></div>
        <div id="wbCaptureComparisonSlot" class="wb-capture-comparison-slot"></div>
      </section>
      <section class="wb-primary-panel" id="wbTabHerramientas" role="tabpanel" aria-labelledby="wbTabButtonHerramientas" data-wb-panel="herramientas" hidden>
        <div class="wb-panel-nav-actions"><button class="wb-back-home" type="button" data-wb-home><span aria-hidden="true">←</span> Volver al centro</button><a class="wb-open-installed-game" data-wb-open-installed-app href="https://bonillamarquezpablo-lab.github.io/Minimo-android/" aria-label="Abrir EL SIN NOMBRE en la aplicación instalada">▶ Abrir juego instalado</a></div>
        <div class="wb-pane-intro"><span class="wb-pane-kicker">SISTEMAS AVANZADOS</span><h3>Más herramientas</h3><p>Abre solo el bloque que necesites.</p></div>
        <div id="wbSingleToolGroups" class="wb-single-tool-groups"></div><div id="wbToolsFooterSlot"></div>
      </section>
      <section class="wb-primary-panel" id="wbTabHistoria" role="tabpanel" aria-labelledby="wbTabButtonHistoria" data-wb-panel="historia" hidden>
        <div class="wb-panel-nav-actions"><button class="wb-back-home" type="button" data-wb-home><span aria-hidden="true">←</span> Volver al centro</button><a class="wb-open-installed-game" data-wb-open-installed-app href="https://bonillamarquezpablo-lab.github.io/Minimo-android/" aria-label="Abrir EL SIN NOMBRE en la aplicación instalada">▶ Abrir juego instalado</a></div>
        <div class="wb-pane-intro"><span class="wb-pane-kicker">MEMORIA DEL PROYECTO</span><h3>Historia y actualizaciones</h3><p>Versiones y cambios del proyecto. Cada entrada conserva el enlace original.</p></div>
        <div class="wb-history-root" id="wbGameHistoryRoot"><p class="wb-history-status" id="wbGameHistoryStatus" role="status" aria-live="polite">El historial se carga al abrir este apartado.</p><div class="wb-history-list" id="wbGameHistoryList"></div><button class="wb-history-older" id="wbGameHistoryMore" type="button" hidden>Cargar actualizaciones anteriores</button></div>
      </section>`;
    page.querySelector("#wbReportArchiveSlot").append(legacyReportPage());
    return page;
  }

  function buildWorkbench(main) {
    const sections=new Map(Array.from(main.querySelectorAll(":scope > section.section")).map(section=>[section.id,section]));
    const shell=node("section","workbench-shell workbench-five-shell");
    shell.id="inspector-workbench";
    const home=reportPage();
    shell.append(home); main.prepend(shell);
    const move=(source,target)=>{
      const element=typeof source==="string"?document.getElementById(source):source;
      const host=typeof target==="string"?home.querySelector("#"+target):target;
      if(element&&host)host.append(element);
      return element;
    };

    const legacy=home.querySelector("#wbReportArchiveSlot");
    const report=legacy&&legacy.querySelector("#wb-legacy-report");
    const live=sections.get("diagnostico-en-vivo");
    if(live){
      move(live,"wbGameSessionSlot");
      const heading=live.querySelector(".section-heading h2");
      const intro=live.querySelector(".section-heading p");
      if(heading)heading.textContent="Partida real";
      if(intro)intro.textContent="Entra al mundo: medimos automáticamente. Marca los tirones y finaliza para guardar el informe.";
      const start=live.querySelector("#liveGameStart"), sample=live.querySelector("#liveGameSample");
      const incident=live.querySelector("#liveCaptureIncident"), stop=live.querySelector("#liveGameStop");
      if(start){start.textContent="Abrir partida real";start.classList.add("wb-single-start");}
      if(sample){sample.textContent="Capturar muestra";sample.classList.add("wb-game-sample");}
      if(incident)incident.textContent="Marcar tirón";
      if(stop)stop.textContent="Finalizar y guardar informe";
      const device=live.querySelector("#livePhysicalDevice")?.closest("label");
      const profiler=live.querySelector("#liveEnableGpuProfiler")?.closest("label");
      const actionRow=live.querySelector(".live-diagnostic-actions");
      if(actionRow&&start&&sample&&incident&&stop){
        const primary=node("div","wb-live-primary-action");
        const secondary=node("div","wb-live-secondary-actions");
        const statusLine=node("div","wb-live-statusline");
        const options=node("details","wb-live-options");
        const optionsSummary=node("summary","","Opciones de medición");
        const optionsBody=node("div","wb-live-options-body");
        const status=actionRow.querySelector("#liveDiagnosticStatus");
        primary.append(start);
        secondary.append(sample,incident,stop);
        if(status){statusLine.append(status);status.classList.add("wb-live-status-text");}
        options.append(optionsSummary,optionsBody);
        if(device)optionsBody.append(device);
        if(profiler)optionsBody.append(profiler);
        actionRow.classList.add("wb-live-control-stack");
        actionRow.replaceChildren(primary,secondary,statusLine,options);
      }
      const card=live.querySelector(".live-diagnostic-card");
      // Manual game screenshots do not belong in Capturas. That tab is reserved for
      // deterministic before/after version comparisons; automatic test evidence stays in Tests.
      if(card){
        const metrics=card.querySelector(".live-diagnostic-grid");
        if(metrics){
          const quick=node("div","wb-game-quick-metrics");
          quick.setAttribute("aria-label","Lecturas rápidas de la partida");
          const frame=card.querySelector("#liveGameFrameWrap");
          if(frame)frame.after(quick);else card.append(quick);
          for(const id of ["liveFps","liveP95","liveWorldCpu","liveGpu"]){
            const item=card.querySelector("#"+id)?.parentElement;
            if(item)quick.append(item);
          }
          const advanced=node("details","wb-game-advanced");
          advanced.append(node("summary","","Más datos, incidencias y evidencia técnica"));
          const body=node("div","wb-game-advanced-content");advanced.append(body);card.append(advanced);body.append(metrics);
          for(const selector of [".live-incident-vault",".live-finding-panel","#liveDiagnosticSource"]){
            const item=card.querySelector(selector);if(item)body.append(item);
          }
          const reportActions=Array.from(card.querySelectorAll(".live-diagnostic-actions")).find(item=>item.querySelector("#liveDownloadReport"));
          if(reportActions)body.append(reportActions);
          const note=Array.from(card.children).find(item=>item.matches("p.live-diagnostic-note"));
          if(note)body.append(note);
          const technical=card.querySelector("details.technical");if(technical)body.append(technical);
        }
      }
    }

    if(report){
      const title=report.querySelector("#wbHomeTitle"), intro=title?.nextElementSibling;
      if(title)title.textContent="Historial anterior de partidas";
      if(intro)intro.textContent="Archivo histórico de los informes registrados por el juego o importados. El informe principal de esta pestaña se genera desde la sesión medida en Partida.";
      const meta=report.querySelector("#wbReportMeta");
      if(meta)meta.textContent="Este archivo se conserva separado de las sesiones nuevas del Inspector.";
      const archiveText=report.querySelector("#wbReportMore > p");
      if(archiveText)archiveText.textContent="Los informes archivados pertenecen a este navegador y perfil. Las nuevas sesiones del Inspector aparecen arriba, sin mezclarse con este historial.";
    }

    const host=home.querySelector("#wbSingleToolGroups");
    for(const group of groups){
      if(group.id==="performance"){
        const panel=node("details","wb-single-tool-group wb-capture-performance-shortcut");
        panel.dataset.group=group.id;
        panel.append(node("summary","","Rendimiento"));
        const shortcut=node("button","wb-tools-shortcut-button","Abrir mediciones de rendimiento");
        shortcut.type="button";
        shortcut.addEventListener("click",()=>window.__ELSN_CAPTURE_NAV__?.("rendimiento"));
        panel.append(shortcut);host.append(panel);continue;
      }
      const panel=node("details","wb-single-tool-group");panel.dataset.group=group.id;
      panel.append(node("summary","",group.label));
      const content=node("div","wb-single-tool-content");
      for(const [id] of group.sections){
        const section=sections.get(id);if(!section)continue;
        section.classList.add("wb-single-embedded-section");content.append(section);
      }
      panel.append(content);host.append(panel);
    }
    const shortcuts=report?.querySelector(".wb-mode-section");
    if(shortcuts){
      const quickAccess=node("details","wb-single-tool-group wb-quick-access");
      quickAccess.append(node("summary","","Accesos rápidos"));
      quickAccess.append(shortcuts);
      host.append(quickAccess);
    }
    move(sections.get("comparativa"),"wbCaptureComparisonSlot");
    const captureSection=sections.get("comparativa");
    const captureTarget=id=>captureSection?.querySelector("#"+id)||null;
    if(captureSection){
      move(captureSection.querySelector("#liveCapturePreview"),captureTarget("captureAllLiveSlot"));
      move(captureSection.querySelector(".capture-request-details"),captureTarget("captureQuickCaptureSlot"));
      move(captureSection.querySelector(".capture-lab"),captureTarget("captureComparisonSlot"));
        const evidenceGrid=document.getElementById("evidenceGrid");
      const evidenceHeading=evidenceGrid?.previousElementSibling;
      const evidenceFeed=node("section","capture-evidence-feed");
      if(evidenceHeading)evidenceFeed.append(evidenceHeading);
      if(evidenceGrid)evidenceFeed.append(evidenceGrid);
      captureTarget("captureEvidenceSlot")?.append(evidenceFeed);
      move(sections.get("telemetria"),captureTarget("capturePerformanceSlot"));
    }
    const captureTabs=Array.from(captureSection?.querySelectorAll("[data-capture-tab]")||[]);
    const capturePanels=Array.from(captureSection?.querySelectorAll("[data-capture-panel]")||[]);
    const setCaptureView=(id,focus=false)=>{
      if(!capturePanels.some(panel=>panel.dataset.capturePanel===id))return false;
      captureSection.dataset.activeView=id;
      document.body.dataset.inspectorCaptureView=id;
      captureTabs.forEach(tab=>{
        const active=tab.dataset.captureTab===id;
        tab.setAttribute("aria-selected",String(active));
        tab.tabIndex=active?0:-1;
        if(active&&focus)tab.focus();
      });
      capturePanels.forEach(panel=>{
        const hidden=panel.dataset.capturePanel!==id;
        panel.hidden=hidden;
        panel.setAttribute("aria-hidden",String(hidden));
        panel.inert=hidden;
        if(!hidden)panel.scrollTop=0;
      });
      captureSection.scrollTop=0;
      try{sessionStorage.setItem("elsn-capture-workspace-tab",id);}catch(_){}
      return true;
    };
    captureTabs.forEach((tab,index)=>tab.addEventListener("click",()=>setCaptureView(tab.dataset.captureTab)));
    captureTabs.forEach((tab,index)=>tab.addEventListener("keydown",event=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
      event.preventDefault();
      const next=event.key==="Home"?0:event.key==="End"?captureTabs.length-1:
        (index+(event.key==="ArrowRight"?1:-1)+captureTabs.length)%captureTabs.length;
      setCaptureView(captureTabs[next].dataset.captureTab,true);
    }));
    captureSection?.querySelectorAll("[data-capture-open-tab]").forEach(button=>
      button.addEventListener("click",()=>setCaptureView(button.dataset.captureOpenTab)));
    const openQuickCapture=()=>{
      setCaptureView("all");
      const details=captureSection?.querySelector(".capture-request-details");
      if(details){details.open=true;details.scrollIntoView({behavior:"smooth",block:"start"});}
    };
    captureSection?.querySelectorAll("[data-capture-open-quick]").forEach(button=>
      button.addEventListener("click",openQuickCapture));
    window.__ELSN_CAPTURE_NAV__=id=>setCaptureView(id);
    let initialCaptureView="comparativas";
    try{
      const saved=sessionStorage.getItem("elsn-capture-workspace-tab");
      if(["all","comparativas","evidencias","rendimiento"].includes(saved))initialCaptureView=saved;
    }catch(_){}
    setCaptureView(initialCaptureView);
    const footer=main.querySelector(":scope > .footer");if(footer)move(footer,"wbToolsFooterSlot");

    const buttons=Array.from(home.querySelectorAll("[data-wb-tab]"));
    const panels=Array.from(home.querySelectorAll("[data-wb-panel]"));
    const dashboard=home.querySelector("#wbInspectorHome");
    const activate=(id,focus=false)=>{
      const isHome=id==="inicio";
      if(!isHome&&!panels.some(panel=>panel.dataset.wbPanel===id))return false;
      home.dataset.activeScreen=id;
      if(dashboard){
        dashboard.hidden=!isHome;
        dashboard.setAttribute("aria-hidden",String(!isHome));
        dashboard.inert=!isHome;
      }
      document.body.dataset.inspectorScreen=id;
      document.documentElement.classList.toggle("elsn-capture-screen-lock",id==="capturas");
      buttons.forEach(button=>{
        const active=!isHome&&button.dataset.wbTab===id;
        button.setAttribute("aria-pressed",String(active));
        if(active&&focus)button.focus();
      });
      panels.forEach(panel=>{
        const hidden=isHome||panel.dataset.wbPanel!==id;
        panel.hidden=hidden;
        panel.setAttribute("aria-hidden",String(hidden));
        panel.inert=hidden;
      });
      try{sessionStorage.setItem("elsn-inspector-primary-tab",id);}catch(_){}
      if(id==="historia")window.dispatchEvent(new CustomEvent("elsn-inspector-history-open"));
      if(focus&&isHome)dashboard?.querySelector(".wb-cover-card")?.focus();
      window.scrollTo({top:0,behavior:focus?"smooth":"auto"});
      return true;
    };
    buttons.forEach(button=>button.addEventListener("click",()=>activate(button.dataset.wbTab)));
    home.querySelectorAll("[data-wb-home]").forEach(button=>button.addEventListener("click",()=>activate("inicio",true)));
    home.querySelectorAll("[data-wb-open-group]").forEach(button=>button.addEventListener("click",()=>{
      window.__ELSN_INSPECTOR_NAV__?.(button.dataset.wbOpenGroup);
    }));
    activate("inicio");

    home.querySelectorAll(".wb-mode-card[data-open-page]").forEach(button=>{
      button.addEventListener("click",()=>{
        const page=Number(button.dataset.openPage);
        const subview=button.dataset.openSubview||undefined;
        window.__ELSN_INSPECTOR_NAV__?.(page,subview);
      });
    });
    window.__ELSN_INSPECTOR_NAV__=(groupId,subviewId)=>{
      const index=typeof groupId==="number"?groupId-1:groups.findIndex(group=>group.id===groupId);
      const group=groups[index];if(!group)return false;
      activate("herramientas");
      const panel=Array.from(host.children).find(item=>item.dataset.group===group.id);
      if(panel)panel.open=true;
      if(subviewId)document.getElementById(subviewId)?.scrollIntoView({behavior:"smooth",block:"start"});
      else panel?.scrollIntoView({behavior:"smooth",block:"start"});
      return true;
    };
  }
  function setUiMode(mode) {
    const expert = mode === "expert";
    document.body.classList.toggle("inspector-expert",expert);
    document.body.classList.toggle("inspector-guided",!expert);
    document.querySelectorAll("[data-ui-mode]").forEach(button=>{
      const active = button.dataset.uiMode === (expert ? "expert" : "guided");
      button.setAttribute("aria-pressed",String(active));
      button.classList.toggle("is-active",active);
    });
    const hint = $("workbenchModeHint");
    if (hint) hint.textContent = expert
      ? "Se muestran también todas las mediciones y controles avanzados."
      : "Se muestran primero las conclusiones; el resto sigue disponible.";
    try { sessionStorage.setItem("elsn-inspector-ui-mode",expert?"expert":"guided"); } catch (_) {}
  }

  function setActiveTab(index) {
    activePage = Math.max(0,Math.min(tabButtons.length-1,index));
    tabButtons.forEach((button,i)=>{
      button.setAttribute("aria-selected",String(i===activePage));
      button.tabIndex = i===activePage ? 0 : -1;
    });
    Array.from(deck.children).forEach((page,i)=>{
      const inactive = i!==activePage;
      page.setAttribute("aria-hidden",String(inactive));
      page.inert = inactive;
    });
  }

  function goToPage(index, smooth=true) {
    if (!deck) return;
    const next = Math.max(0,Math.min(deck.children.length-1,index));
    setActiveTab(next);
    deck.scrollTo({left:next*deck.clientWidth,behavior:smooth?"smooth":"auto"});
  }


  function selectSubview(page,id) {
    if (!page) return;
    page.querySelectorAll(".workbench-subview").forEach(view=>{
      view.hidden = view.dataset.subview!==id;
    });
    page.querySelectorAll(".workbench-subtab").forEach(button=>{
      button.setAttribute("aria-pressed",String(button.dataset.subtab===id));
    });
  }

  function metricCard(label,value,note) {
    return '<article class="wb-stat"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>';
  }

  function sparkline(samples) {
    const series = samples.map(sample=>finite(sample.fps)).filter(value=>value!==null);
    if (series.length < 2) return '<div class="wb-chart-empty">No hay suficientes lecturas para dibujar la evolución.</div>';
    const min = Math.min(...series), max = Math.max(...series), span = Math.max(1,max-min);
    const points = series.map((value,index)=>{
      const x = 5 + index * 390 / (series.length-1);
      const y = 82 - ((value-min)/span)*66;
      return x.toFixed(1)+","+y.toFixed(1);
    }).join(" ");
    return '<div class="wb-sparkline"><div><span>EVOLUCIÓN DE FPS</span><strong>'+fmt(min,0)+'–'+fmt(max,0)+' FPS</strong></div><svg viewBox="0 0 400 92" role="img" aria-label="Evolución de FPS durante la partida"><line x1="5" y1="82" x2="395" y2="82"/><polyline points="'+points+'"/></svg></div>';
  }

  function renderCard(hostId,eyebrow,title,paragraphs,extraClass="") {
    const host = $(hostId);
    if (!host) return;
    host.className = "wb-report-card " + extraClass;
    host.innerHTML = '<div class="wb-card-eyebrow">'+esc(eyebrow)+'</div><h3>'+esc(title)+'</h3>'+
      paragraphs.map(text=>'<p>'+esc(text)+'</p>').join("");
  }

  function reportFinding(severity,title,body) {
    const label = severity==="critical" ? "Prioridad alta" : severity==="warning" ? "Revisar" : "Dato";
    return '<article class="wb-action-item wb-'+severity+'"><span class="wb-action-label">'+label+'</span><div><strong>'+esc(title)+'</strong><p>'+esc(body)+'</p></div></article>';
  }

  function renderWorldEvidence(world) {
    const host = $("wbReportWorld");
    if (!host) return;
    if (!world) {
      host.innerHTML = '<div class="wb-card-eyebrow">EVIDENCIA DEL MUNDO 3D</div><h3>Inspección final no disponible</h3><p>La partida no guardó una captura final del mundo. No se puede concluir que las mallas, objetos o colisiones estén correctos.</p>';
      return;
    }
    const captureDuration = finite(world.captureDurationMs);
    const modeLabel = world.mode === "automatic-post-session-idle"
      ? "Inspección automática al finalizar"
      : world.mode === "on-demand-only" ? "Inspección bajo demanda" : (world.mode || "Modo no indicado");
    const statusLabel = world.status === "captured" ? "Captura realizada"
      : world.status === "failed" ? "Captura fallida"
      : world.status === "unavailable" ? "No disponible" : "Estado no registrado";
    if (world.error || world.status === "failed" || world.status === "unavailable") {
      const detail = world.error || world.reason || "La inspección no devolvió un inventario utilizable.";
      host.innerHTML = '<div class="wb-card-eyebrow">EVIDENCIA DEL MUNDO 3D</div><h3>'+esc(statusLabel)+'</h3>'+
        '<p>'+esc(modeLabel)+' · duración '+esc(fmtMs(captureDuration))+'</p><p>'+esc(detail)+'</p>';
      return;
    }
    const meshes = world.meshes || {};
    const terrain = world.terrainObjects || {};
    const collisions = world.collisions || {};
    const structures = world.structureAudit || {};
    const textures = world.textures || {};
    const buried = finite(terrain.fullyBuriedCount) ?? 0;
    const penetrating = finite(terrain.penetratingCount) ?? 0;
    const intentionalEmbedded = finite(terrain.intentionalEmbeddedCount) ?? 0;
    const excludedOffscreenReferences = finite(terrain.excludedOffscreenReferenceCount) ?? 0;
    const invalidTransforms = finite(meshes.invalidTransformCount) ?? 0;
    const invalidColliders = finite(collisions.invalidPositionCount) ?? 0;
    const unsafeVisible = finite(structures.visibleInvalidAfterRepair) ?? finite(structures.unsafeVisibleBeforeRepair);
    const largest = Array.isArray(meshes.largestVisibleMeshes) ? meshes.largestVisibleMeshes.slice(0,5) : [];
    const actorGroups = Object.entries(world.actors || {}).filter(([,group])=>group && typeof group==="object");
    const actorTotal = actorGroups.reduce((sum,[,group])=>sum+(finite(group.count)??(group.returned?.length||0)),0);
    const actorTruncated = actorGroups.reduce((sum,[,group])=>sum+(finite(group.truncated)??0),0);
    const texturePending = finite(textures.pendingCount);
    const meshPartial = (finite(meshes.truncated) || 0) > 0 ||
      !!(world.dataQuality && world.dataQuality.fullMeshInventory === false);
    const terrainStatus = terrain.complete === true ? "Auditoría completa"
      : terrain.complete === false ? "Auditoría parcial" : "Sin estado";
    const limitText = world.limits
      ? " · límites "+fmt(world.limits.maxMeshes,0)+" mallas / "+fmt(world.limits.maxActors,0)+" actores" : "";
    const rows = [
      ["Estado de captura",statusLabel],
      ["Modo de inspección",modeLabel],
      ["Duración de la captura",fmtMs(captureDuration)],
      ["Mallas inventariadas",fmt(meshes.count,0)+(meshPartial?" · inventario parcial":"")],
      ["Cobertura del inventario",meshPartial?"Parcial o truncada":meshes.included===true?"Inventario incluido":"No confirmada"],
      ["Auditoría del terreno",terrainStatus],
      ["Objetos enterrados",fmt(buried,0)],
      ["Objetos que penetran el terreno",fmt(penetrating,0)],
      ["Vegetación y rocas asentadas intencionadamente",fmt(intentionalEmbedded,0)],
      ["Plantillas fuera del mundo excluidas",fmt(excludedOffscreenReferences,0)],
      ["Transformaciones inválidas",fmt(invalidTransforms,0)],
      ["Colisionadores con posición inválida",fmt(invalidColliders,0)],
      ["Estructuras inseguras visibles",fmt(unsafeVisible,0)],
      ["Texturas pendientes",texturePending===null?"Sin medir":fmt(texturePending,0)],
      ["Actores registrados",fmt(actorTotal,0)],
      ["Actores no incluidos por límite",fmt(actorTruncated,0)]
    ];
    const rowHtml=rows.map(([label,value])=>'<div class="wb-evidence-row"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>').join("");
    const largestHtml=largest.length?'<div class="wb-evidence-subtitle">Mallas visibles con más vértices (no implica que estén defectuosas)</div>'+largest.map(item=>'<div class="wb-evidence-row"><span>'+esc(item.name||"Malla sin nombre")+' · '+esc(item.material||"sin material")+'</span><strong>'+esc(fmt(item.vertices,0))+' vértices</strong></div>').join(""):'<p>No hay inventario de mallas detallado en este informe.</p>';
    const caveats = [];
    if (meshPartial) caveats.push("El inventario de mallas es parcial o está truncado; sus recuentos no representan toda la escena.");
    if (terrain.complete === false) caveats.push("La auditoría de objetos del terreno no se completó.");
    if (intentionalEmbedded > 0) caveats.push("Los asentamientos naturales se muestran por separado y no se cuentan como defectos de cimentación.");
    if (excludedOffscreenReferences > 0) caveats.push("Se excluyeron referencias de geometría aparcadas muy por debajo del mundo jugable; no son objetos enterrados visibles.");
    if (actorTruncated > 0) caveats.push("El límite de actores dejó "+actorTruncated+" entradas fuera del detalle.");
    if (!caveats.length) caveats.push("Lectura de solo inspección: no mueve, oculta ni elimina objetos.");
    host.innerHTML='<div class="wb-card-eyebrow">EVIDENCIA DEL MUNDO 3D · '+esc(world.source||"Babylon.js")+'</div><h3>Geometría, físicas y objetos</h3>'+
      '<p>'+esc(modeLabel+limitText)+'</p>'+
      '<div class="wb-evidence-list">'+rowHtml+'</div>'+largestHtml+
      '<p>'+esc(caveats.join(" "))+'</p>';
  }
  function reportComparison(current, previous) {
    const host=$("wbReportComparison");
    if(!host)return;
    if(!previous){
      host.innerHTML='<div class="wb-card-eyebrow">EVOLUCIÓN ENTRE PARTIDAS</div><h3>Sin sesión anterior</h3><p>Cuando haya dos partidas guardadas, se compararán fluidez, tiempos de fotograma, mallas, memoria y errores. No se mezclan datos de dispositivos o builds distintos sin indicarlo.</p>';
      return;
    }
    const metrics=report=>{
      const samples=Array.isArray(report.samples)?report.samples:[];
      const summary=report.summary||{};
      const fps=summary.fps||{};
      const frame=summary.frameTimeMs||{};
      const fpsValues=valuesAt(samples,"fps");
      return {
        average:finite(fps.average)??(fpsValues.length?fpsValues.reduce((a,b)=>a+b,0)/fpsValues.length:null),
        minimum:finite(fps.minimum)??(fpsValues.length?Math.min(...fpsValues):null),
        p95:finite(frame.p95Median)??median(valuesAt(samples,"frameTiming.p95Ms")),
        meshes:median(valuesAt(samples,"scene.meshCount")),
        heap:finite((summary.memory||{}).jsHeapUsedMedianMB),
        errors:Array.isArray(report.runtimeErrors)?report.runtimeErrors.length:0
      };
    };
    const now=metrics(current),before=metrics(previous);
    const comparable=current.gameBuild===previous.gameBuild;
    const diff=(a,b,invert=false)=>a===null||b===null?"Sin datos":(a===b?"Sin cambio":((invert?(a<b):(a>b))?"Mejora":"Empeora")+" · "+fmt(Math.abs(a-b),1));
    const rows=[
      ["FPS medios",diff(now.average,before.average)],
      ["FPS mínimos",diff(now.minimum,before.minimum)],
      ["Frame time p95",diff(now.p95,before.p95,true)],
      ["Mallas medias",now.meshes===null||before.meshes===null?"Sin datos":(now.meshes===before.meshes?"Sin cambio":"Cambio · "+fmt(now.meshes-before.meshes,0)+" mallas; no implica mejora por sí solo")],
      ["Memoria JavaScript",diff(now.heap,before.heap,true)],
      ["Errores JavaScript",diff(now.errors,before.errors,true)]
    ];
    host.innerHTML='<div class="wb-card-eyebrow">EVOLUCIÓN ENTRE PARTIDAS</div><h3>'+(comparable?"Mismo build":"Builds diferentes")+'</h3>'+
      '<p>Actual: '+esc(current.gameBuild||"desconocido")+' · Anterior: '+esc(previous.gameBuild||"desconocido")+'. '+(comparable?"Comparación orientativa de sesiones guardadas.":"La comparación se muestra con cautela porque cambió la versión del juego.")+'</p>'+
      '<div class="wb-evidence-list">'+rows.map(([label,value])=>'<div class="wb-evidence-row"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>').join("")+'</div>';
  }

  function renderCorrelations(report, values) {
    const host=$("wbReportCorrelations");
    if(!host)return;
    const {p95,renderCpu,worldCpu,gpuValues,grass,shadows,meshCounts,vertices}=values;
    const items=[];
    const poor=p95!==null&&p95>20;
    if(poor&&renderCpu!==null&&renderCpu>8&&meshCounts.length&&vertices.length)
      items.push(reportFinding("warning","Carga de escena y preparación de render coinciden","Hay tiempos altos de preparación CPU junto con una escena de geometría considerable. Medir selección de mallas, materiales y sombras por separado."));
    if(poor&&worldCpu!==null&&worldCpu>8)
      items.push(reportFinding("warning","La actualización del mundo puede estar contribuyendo","El tiempo de actualización CPU coincide con ventanas de baja fluidez. Revisar IA, físicas, navegación y sistemas de mundo sin desactivarlos."));
    if(poor&&grass.length&&shadows.length)
      items.push(reportFinding("warning","Vegetación y sombras merecen una prueba controlada","Se registran instancias de hierba y emisores de sombra durante la pérdida de fluidez. Comparar el coste de ambos subsistemas en una ruta idéntica; no asumir causalidad."));
    if(poor&&gpuValues.length)
      items.push(reportFinding("warning","Hay tiempo GPU medido durante la pérdida de fluidez","Contrastar el tiempo GPU con CPU y frame time para distinguir saturación de GPU de esperas del pipeline."));
    if(poor&&!gpuValues.length)
      items.push(reportFinding("critical","Falta evidencia para separar CPU y GPU","La sesión muestra inestabilidad, pero no hay tiempo GPU válido. Activar el perfilador opcional en una segunda sesión comparable."));
    if(!items.length)
      items.push(reportFinding("info","Sin correlaciones suficientes","Se necesitan muestras simultáneas y suficientes para relacionar carga gráfica, actualización del mundo y tiempos de fotograma."));
    host.innerHTML=items.join("");
  }

  const PATROL_REPORT_URL = "https://raw.githubusercontent.com/bonillamarquezpablo-lab/Minimo-android/inspector-status/inspector/data/explorer-patrol/latest.json";

  async function loadLatestObserverPatrol(currentBuild) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(PATROL_REPORT_URL + "?t=" + Date.now(), {
        method: "GET", cache: "no-store", mode: "cors", credentials: "omit",
        headers: { "Accept": "application/json" }, signal: controller.signal
      });
      if (!response.ok) throw new Error("No hay una patrulla publicada disponible (HTTP " + response.status + ").");
      const body = await response.text();
      if (body.length > 2 * 1024 * 1024) throw new Error("El informe de patrulla supera el límite de lectura.");
      const parsed = JSON.parse(body);
      latestPatrolRaw = parsed;
      const core = window.ELSN_NPC_AGENT_CORE;
      if (!core || typeof core.analyzeObserverPatrol !== "function") throw new Error("El análisis de patrulla no está disponible.");
      const analyzed = core.analyzeObserverPatrol(parsed, currentBuild);
      if (!analyzed) throw new Error("El informe publicado no corresponde a una patrulla compatible.");
      return analyzed;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function rememberObserverPatrol(patrol) {
    const api = window.__ELSN_NPC_AGENT_SYSTEM__;
    if (!patrol || !api || typeof api.remember !== "function") return;
    try {
      if (api.ready) await api.ready;
      for (const agent of patrol.agents.slice(0, 8)) {
        const safeName = String(agent.name || "agent").toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 36);
        const evidence = {
          source: "observer-patrol",
          patrolRunId: patrol.runId,
          patrolRunSha: patrol.runSha,
          patrolBuild: patrol.build,
          renderer: patrol.renderer,
          finishedAt: patrol.finishedAt,
          verdict: patrol.verdict,
          issueCount: agent.issues.length,
          issues: agent.issues.slice(0, 6).map(issue => ({
            title: issue.title, detail: issue.detail, severity: issue.severity,
            islandIndex: issue.islandIndex, position: issue.position
          })),
          missing: agent.missing.slice(0, 6)
        };
        try {
          await api.remember({
            id: "observer-patrol:" + patrol.runId + ":" + safeName,
            source: "system",
            npcId: agent.name,
            roleId: "general",
            domain: "observer-patrol",
            kind: agent.issues.length ? "diagnosis" : "observation",
            status: agent.severity,
            summary: "Patrulla independiente · " + agent.name + ": " + (agent.summary || "lectura registrada"),
            evidence
          });
        } catch (_) {}
      }
    } catch (_) {}
  }

  let observerPatrolRefreshPromise = null;

  // The patrol is independent evidence. Never make local match-history rendering wait for its network request.
  function refreshObserverPatrolInBackground(reportBuild = null) {
    if (observerPatrolRefreshPromise) return observerPatrolRefreshPromise;
    observerPatrolRefreshPromise = (async () => {
      try {
        latestPatrolIntelligence = await loadLatestObserverPatrol(reportBuild);
        const core = window.ELSN_NPC_AGENT_CORE;
        const resolvedBuild = latestReport && latestReport.gameBuild || reportBuild || null;
        if (latestPatrolRaw && core && typeof core.analyzeObserverPatrol === "function") {
          latestPatrolIntelligence = core.analyzeObserverPatrol(latestPatrolRaw, resolvedBuild) || latestPatrolIntelligence;
        }
        renderObserverPatrol(latestPatrolIntelligence);
        await rememberObserverPatrol(latestPatrolIntelligence);
        if (latestReport) {
          latestReport.observerPatrol = latestPatrolIntelligence;
          const jsonHost = $("wbReportJson");
          if (jsonHost) jsonHost.textContent = JSON.stringify(latestReport, null, 2);
        }
      } catch (error) {
        latestPatrolRaw = null;
        latestPatrolIntelligence = null;
        renderObserverPatrol(null, String(error && error.message || error));
      }
    })().finally(() => {
      observerPatrolRefreshPromise = null;
    });
    return observerPatrolRefreshPromise;
  }

  function renderObserverPatrol(patrol, error) {
    const meta = $("wbPatrolMeta");
    const summary = $("wbPatrolSummary");
    const host = $("wbPatrolAgents");
    const cautions = $("wbPatrolCautions");
    if (!meta || !summary || !host || !cautions) return;
    if (!patrol) {
      meta.textContent = error || "Todavía no hay una observación publicada. Puedes iniciar una desde el enlace inferior.";
      summary.replaceChildren();
      host.innerHTML = '<p>No hay datos independientes de observación disponibles. El informe de tus partidas sigue funcionando por separado.</p>';
      cautions.replaceChildren();
      return;
    }
    meta.textContent = "Build " + patrol.build + " · " + (patrol.finishedAt ? niceDate(patrol.finishedAt) : "fecha no disponible") +
      " · " + patrol.renderer;
    summary.innerHTML =
      '<span><strong>' + esc(patrol.world.observedIslands ?? patrol.world.visitedIslands ?? "—") + '/' + esc(patrol.world.expectedIslands ?? "—") + '</strong> puntos de cámara observados</span>' +
      '<span><strong>' + esc((patrol.world.physicalRoutes || []).filter(route => route.status === "complete").length) + '/' + esc(patrol.world.expectedIslands ?? "—") + '</strong> rutas físicas NPC</span>' +
      '<span><strong>' + esc(patrol.issueCount) + '</strong> avisos o fallos registrados</span>' +
      '<span><strong>' + esc(patrol.missingCount) + '</strong> comprobaciones pendientes</span>' +
      '<span><strong>' + esc(patrol.world.grassStreaming?.coveragePercent === null || patrol.world.grassStreaming?.coveragePercent === undefined ? "—" : fmt(patrol.world.grassStreaming.coveragePercent, 1) + "%") + '</strong> hierba colocada vs objetivo</span>';
    host.innerHTML = patrol.agents.map(agent => {
      const state = agent.severity === "critical" ? "critical" : agent.severity === "warning" ? "warning" :
        agent.severity === "ok" ? "ok" : "unknown";
      const issues = agent.issues.map(issue => {
        const island = issue.islandIndex === null ? "" : " · Isla " + (issue.islandIndex + 1);
        const pos = issue.position
          ? " · X " + fmt(issue.position.x, 2) + " · Z " + fmt(issue.position.z, 2)
          : "";
        const severity = issue.severity === "critical" ? "Fallo detectado" :
          issue.severity === "warning" ? "Aviso" : "Dato";
        const nextStep = issue.nextStep ? '<p class="wb-patrol-next-step"><strong>Siguiente revisión:</strong> ' + esc(issue.nextStep) + '</p>' : "";
        return '<div class="wb-patrol-issue"><span class="wb-patrol-issue-status">' + severity + '</span><div><strong>' + esc(issue.title) + '</strong><p>' + esc(issue.detail) + esc(island + pos) + '</p>' + nextStep + '</div></div>';
      }).join("");
      const missing = agent.missing.length
        ? '<details class="wb-patrol-missing"><summary>Pendiente de comprobar (' + agent.missing.length + ')</summary><ul>' + agent.missing.map(item => '<li>' + esc(item) + '</li>').join("") + '</ul></details>' : "";
      return '<article class="wb-patrol-agent wb-patrol-' + state + '">' +
        '<div class="wb-patrol-agent-head"><div><strong>' + esc(agent.specialization || "Especialidad no informada") + '</strong><span>Agente de patrulla: ' + esc(agent.name) + '</span></div>' +
        '<span>' + (state === "critical" ? "Incidencias" : state === "warning" ? "Avisos" : state === "ok" ? "Comprobado" : "Datos incompletos") + '</span></div>' +
        '<p>' + esc(agent.summary) + '</p>' +
        (issues || '<p class="wb-patrol-none">Sin fallos confirmados en las comprobaciones disponibles.</p>') + missing +
        '</article>';
    }).join("");
    const grassRows = Array.isArray(patrol.world.grassStreaming?.islands)
      ? patrol.world.grassStreaming.islands.slice().sort((a,b) =>
          (finite(a.fillPercent ?? a.coveragePercent) ?? 100) - (finite(b.fillPercent ?? b.coveragePercent) ?? 100))
      : [];
    const grassReasonLabels = {
      terrainOrSlope: "terreno o pendiente",
      occupiedGridCell: "celda ya ocupada",
      minimumSpacing: "separación mínima",
      treeClearance: "árboles",
      rockClearance: "rocas",
      trailClearance: "caminos",
      settlementClearance: "asentamientos",
      worldColliderClearance: "colisiones del mundo"
    };
    const grassAuditHtml = grassRows.length
      ? '<article class="wb-patrol-agent wb-patrol-unknown"><div class="wb-patrol-agent-head"><div><strong>Vegetación · cobertura por isla</strong><span>Objetivo y colocación medidos por el generador</span></div><span>' +
        esc(patrol.world.grassStreaming.mode || "Streaming") + '</span></div><p>Una cobertura inferior al objetivo no se considera por sí sola un defecto: se muestran los filtros que rechazaron posiciones para diferenciar terreno no apto de un límite de intentos.</p>' +
        grassRows.map(island => {
          const fill = finite(island.fillPercent ?? island.coveragePercent);
          const attempts = finite(island.attempts), maxAttempts = finite(island.maxAttempts);
          const reasons = island.rejectionReasons && typeof island.rejectionReasons === "object"
            ? Object.entries(island.rejectionReasons).map(([key,value]) => ({key,count:finite(value)}))
                .filter(item => item.count !== null && item.count > 0).sort((a,b)=>b.count-a.count).slice(0,2)
            : [];
          const reasonText = reasons.length
            ? reasons.map(item => grassReasonLabels[item.key] + ": " + fmt(item.count,0)).join(" · ")
            : "Sin desglose de rechazos";
          const budget = island.attemptBudgetExhausted === true ? " · presupuesto agotado" : "";
          const settlementContext = island.centralSettlement === true
            ? " · asentamiento central · radio seguro " + fmt(island.safeLandRadius,1) + " m · rejilla ×" + fmt(island.candidateGridFactor,2) + " · separación " + fmt(island.minSpacingMeters,2) + " m"
            : "";
          return '<div class="wb-patrol-issue"><span class="wb-patrol-issue-status">' +
            esc(fill === null ? "Sin medir" : fmt(fill,1) + "%") + '</span><div><strong>' +
            esc(island.name || ("Isla " + ((finite(island.islandIndex) ?? -1) + 1))) + '</strong><p>' +
            esc(fmt(island.instances,0) + " / " + fmt(island.target,0) + " matas · " +
              (attempts === null ? "intentos sin medir" : fmt(attempts,0) + " / " + fmt(maxAttempts,0) + " intentos") +
              (island.gridPercent === null || island.gridPercent === undefined ? "" : " · cuadrícula ocupada " + fmt(island.gridPercent,0) + "%") +
              budget + settlementContext) + '</p><small>' + esc(reasonText) + '</small></div></div>';
        }).join("") + '</article>'
      : "";
    if (grassAuditHtml) host.insertAdjacentHTML("beforeend", grassAuditHtml);
    cautions.innerHTML = patrol.cautions.map(item => '<p>' + esc(item) + '</p>').join("");
    if (patrol.runUrl) cautions.insertAdjacentHTML("beforeend",
      '<p><a href="' + esc(patrol.runUrl) + '" target="_blank" rel="noopener noreferrer">Ver ejecución y pruebas originales</a></p>');
  }

  function specialistStatusLabel(status) {
    const labels = {
      "confirmado": "Repetido en varias partidas",
      "probable": "Posible problema",
      "necesita-revision": "Hay algo que revisar",
      "sin-incidencia-observada": "Sin problema observado",
      "evidencia-recogida": "Datos recogidos",
      "sin-datos-suficientes": "Faltan datos"
    };
    return labels[status] || "Estado no confirmado";
  }

  function specialistSourceLabel(source) {
    return source === "external-agent" ? "Agente conectado" :
      source === "operator" ? "Anotación del Inspector" :
      source === "npc" ? "Observación del especialista" : "Registro";
  }


  function renderDiagnosticIncidentQueue(triage) {
    const host=$("wbIncidentQueue");
    if(!host)return;
    if(!triage){
      host.innerHTML='<p class="wb-incident-muted">No hay clasificación de incidencias disponible. El informe técnico original se conserva.</p>';
      return;
    }
    const quality=triage.evidenceQuality||{},summary=triage.summary||{};
    const incidents=Array.isArray(triage.topIncidents)?triage.topIncidents.slice(0,3):[];
    const gaps=Array.isArray(triage.evidenceGaps)?triage.evidenceGaps.slice(0,3):[];
    const tasks=Array.isArray(triage.tasks)?triage.tasks.slice(0,6):[];
    const taskStatusLabel=status=>({
      proposed:"Pendiente de encolar",
      "queued-local":"En cola local · agente externo no conectado",
      "submitted-to-agent":"Enviado al agente conectado",
      "dispatch-failed":"No se pudo encolar",
      verified:"Reparación verificada con pruebas",
      "needs-verification":"Resultado recibido · faltan pruebas",
      "blocked-on-evidence":"Bloqueada · falta evidencia"
    })[status]||"Pendiente de revisión";
    const incidentHtml=incidents.map(item=>
      '<article class="wb-incident-item wb-incident-'+esc(item.priority||'P3')+'">'+
      '<div class="wb-incident-item-head"><span>'+esc(item.priority||'P3')+' · '+esc(item.owner||'Sin propietario')+'</span><strong>'+esc(item.title||item.code||'Incidencia')+'</strong></div>'+
      '<p>'+esc(item.summary||'')+'</p>'+
      '<small>Fuerza de evidencia '+esc(fmt((finite(item.confidence)||0)*100,0))+'/100 (índice heurístico, no probabilidad) · '+esc((item.observations||[]).length)+' lecturas destacadas</small></article>'
    ).join("");
    const gapsHtml=gaps.map(gap=>'<li><strong>'+esc(gap.owner||'Especialista')+':</strong> '+esc(gap.message||gap.code||'Falta evidencia')+'</li>').join("");
    const tasksHtml=tasks.map(task=>
      '<article class="wb-incident-task"><div><strong>'+esc(task.priority||'P3')+' · '+esc(task.owner||'Especialista')+'</strong><span>'+esc(taskStatusLabel(task.status||'proposed'))+'</span></div>'+
      '<p>'+esc(task.goal||'Investigar incidencia')+'</p>'+
      '<small>Criterio de cierre: '+esc((task.acceptanceCriteria||[]).slice(0,2).join(' · ')||'Prueba reproducible y mediciones antes/después')+'</small></article>'
    ).join("");
    host.innerHTML=
      '<div class="wb-incident-queue-head"><div><strong>'+(summary.incidentCount||0)+' incidencias</strong><span>'+(summary.evidenceGaps||0)+' huecos de evidencia · '+(summary.proposedTasks||0)+' tareas propuestas</span></div>'+
      '<small>'+esc(quality.sampleCount||0)+' lecturas · '+esc(fmt(quality.coveragePercent,0))+'% con ventana válida</small></div>'+
      (incidentHtml?'<div class="wb-incident-top">'+incidentHtml+'</div>':'<p class="wb-incident-muted">No hay una incidencia cuantificada en esta captura. Comprueba los huecos de evidencia antes de declarar el sistema correcto.</p>')+
      (gapsHtml?'<details class="wb-incident-gaps"><summary>Qué falta medir ('+gaps.length+')</summary><ul>'+gapsHtml+'</ul></details>':'')+
      (tasksHtml?'<details class="wb-incident-tasks"><summary>Trabajo asignado ('+tasks.length+' primeros)</summary><div>'+tasksHtml+'</div></details>':'');
  }

  function renderSpecialistIntelligence(intelligence) {
    const summaryHost = $("wbSpecialistSummary");
    const cardsHost = $("wbSpecialistCards");
    if (!summaryHost || !cardsHost) return;
    if (!intelligence || !Array.isArray(intelligence.specialists)) {
      summaryHost.textContent = "El análisis de especialistas no está disponible en este navegador.";
      cardsHost.innerHTML = '<p>La partida conserva su informe técnico; no se ha podido cargar el módulo de inteligencia.</p>';
      return;
    }
    const summary = intelligence.summary || {};
    renderDiagnosticIncidentQueue(intelligence.diagnosticTriage || null);
    const review = finite(summary.needReview) ?? 0;
    const observations = finite(summary.recordedSpecialistObservations) ?? 0;
    summaryHost.innerHTML =
      '<span class="wb-specialist-count"><strong>'+esc(summary.specialists||0)+'</strong> especialistas</span>'+
      '<span class="wb-specialist-count"><strong>'+esc(review)+'</strong> con puntos por revisar</span>'+
      '<span class="wb-specialist-count"><strong>'+esc(observations)+'</strong> observaciones asociadas</span>'+
      '<span class="wb-specialist-safety">Análisis y memoria activos · Reparaciones automáticas desactivadas</span>';
    cardsHost.innerHTML = intelligence.specialists.map(specialist => {
      const status = String(specialist.triageStatus || specialist.status || "sin-datos-suficientes");
      const severity = status === "necesita-revision" || status === "confirmado" ? "warning" :
        status === "probable" ? "warning" : status === "sin-incidencia-observada" ? "good" : "neutral";
      const findingHtml = (Array.isArray(specialist.findings) ? specialist.findings : []).slice(0,8).map(finding => {
        const badge = finding.severity === "critical" ? "Prioridad alta" :
          finding.severity === "warning" ? "Revisar" : "Dato recogido";
        const locations = Array.isArray(finding.locations) && finding.locations.length
          ? '<div class="wb-specialist-location">'+finding.locations.map(item=>'<span>'+esc(item)+'</span>').join("")+'</div>' : "";
        return '<div class="wb-specialist-finding"><span class="wb-specialist-finding-tag">'+badge+'</span><div><strong>'+esc(finding.title||"Hallazgo")+'</strong><p>'+esc(finding.summary||"")+'</p>'+locations+'</div></div>';
      }).join("");
      const observationHtml = (Array.isArray(specialist.observations) ? specialist.observations : []).slice(0,6).map(event =>
        '<div class="wb-specialist-observation"><strong>'+esc(specialistSourceLabel(event.source))+'</strong><p>'+esc(event.summary||"")+'</p></div>'
      ).join("");
      const noFinding = !findingHtml ? '<p class="wb-specialist-empty">'+
        (status === "sin-incidencia-observada" ? "No se han encontrado incidencias en las comprobaciones realizadas." :
          status === "evidencia-recogida" ? "Se han guardado mediciones, pero aún no permiten confirmar un fallo." :
            "Todavía faltan datos para emitir una conclusión fiable.")+'</p>' : "";
      return '<article class="wb-specialist-card wb-specialist-'+severity+'">'+
        '<div class="wb-specialist-card-head"><div><span class="wb-specialist-name">'+esc(specialist.name)+'</span><span class="wb-specialist-role">'+esc(specialist.roleId==="performance"?"Rendimiento":specialist.roleId==="water-coast"?"Agua y costa":specialist.roleId==="terrain-structures"?"Terreno y estructuras":"Materiales e iluminación")+'</span></div>'+
        '<span class="wb-specialist-status">'+esc(specialistStatusLabel(status))+'</span></div>'+
        '<p class="wb-specialist-summary-text">'+esc(specialist.summary||"Sin resumen disponible.")+'</p>'+
        findingHtml+noFinding+
        (observationHtml ? '<div class="wb-specialist-observations"><strong>Observaciones guardadas</strong>'+observationHtml+'</div>' : "")+
        '</article>';
    }).join("");
  }

  async function buildSpecialistIntelligence(report, rememberResults, historicalReports) {
    const core = window.ELSN_NPC_AGENT_CORE;
    if (!core || typeof core.analyzeSessionIntelligence !== "function") return null;
    const api = window.__ELSN_NPC_AGENT_SYSTEM__;
    let memory = [];
    if (api) {
      try {
        if (api.ready) await api.ready;
        if (typeof api.getMemory === "function") memory = await api.getMemory({ limit: 200 });
      } catch (_) {}
    }
    const intelligence = core.analyzeSessionIntelligence(report, memory, historicalReports);
    if (rememberResults && api && typeof api.remember === "function" && report && report.sessionId) {
      const names = { "performance":"Eira", "water-coast":"Sól", "terrain-structures":"Ulf", "materials-lighting":"Týr" };
      for (const specialist of intelligence.specialists) {
        try {
          await api.remember({
            id: "session-intelligence:" + String(report.sessionId).slice(0,100) + ":" + specialist.id + ":v1",
            source: "system",
            npcId: names[specialist.roleId] || specialist.name,
            roleId: specialist.roleId,
            domain: specialist.roleId,
            kind: "diagnosis",
            status: specialist.status,
            confidence: specialist.confidence,
            summary: specialist.summary,
            evidence: {
              sessionId: report.sessionId,
              gameBuild: report.gameBuild || null,
              specialistStatus: specialist.status,
              findings: (specialist.findings || []).slice(0,6).map(finding => ({
                title: finding.title, summary: finding.summary, severity: finding.severity
              })),
              metrics: specialist.evidence || {}
            }
          });
        } catch (_) {}
      }

      const triageTasks = intelligence.diagnosticTriage && Array.isArray(intelligence.diagnosticTriage.tasks)
        ? intelligence.diagnosticTriage.tasks.slice(0,6) : [];
      if (triageTasks.length && api && typeof api.submitTask === "function" && typeof api.listAgents === "function") {
        const agents = api.listAgents();
        const knownIds = new Set(memory.map(event => event && event.id).filter(Boolean));
        for (const task of triageTasks) {
          const markerId = "diagnostic-task:" + String(report.sessionId).slice(0,100) + ":" + String(task.issueCode || task.id).slice(0,100);
          const priorTask = memory.find(event => event && event.id === markerId);
          if (priorTask) {
            if (!["verified","needs-verification"].includes(task.status)) task.status = priorTask.status || "queued-local";
            task.queuedTaskId = priorTask.evidence && priorTask.evidence.queuedTaskId || null;
            continue;
          }
          if (knownIds.has(markerId)) continue;
          const agent = agents.find(item => item.roleId === task.ownerRole);
          if (!agent) continue;
          try {
            const detail = [
              task.detail || task.goal,
              "Build: " + (task.gameBuild || report.gameBuild || "desconocido"),
              "Sesión: " + (task.sessionId || report.sessionId),
              "Prioridad: " + (task.priority || "P2"),
              "Evidencias: " + (task.evidenceRefs || []).join(", "),
              "Criterios de aceptación: " + (task.acceptanceCriteria || []).join(" | "),
              "Evidencia obligatoria: " + (task.requiredEvidence || []).join(" | "),
              "No marcar como resuelto sin prueba, SHA y artefacto verificable."
            ].join("\n");
            const submitted = await api.submitTask(agent.id, {
              action: "investigate",
              goal: task.goal,
              detail,
              priority: task.priority,
              issueCode: task.issueCode,
              sessionId: task.sessionId || report.sessionId,
              gameBuild: task.gameBuild || report.gameBuild,
              evidenceRefs: task.evidenceRefs || [],
              acceptanceCriteria: task.acceptanceCriteria || [],
              requiredEvidence: task.requiredEvidence || [],
              verificationRequired: true
            });
            task.status = submitted.bridgeStatus === "connected" ? "submitted-to-agent" : "queued-local";
            task.queuedTaskId = submitted && submitted.task ? submitted.task.id : null;
            await api.remember({
              id: markerId,
              source: "system",
              npcId: agent.npcId,
              roleId: agent.roleId,
              domain: agent.domain,
              kind: "task-proposal",
              status: submitted.bridgeStatus === "connected" ? "submitted-to-agent" : "queued-local",
              summary: task.goal,
              evidence: {
                sessionId: report.sessionId,
                gameBuild: report.gameBuild || null,
                issueCode: task.issueCode,
                priority: task.priority,
                queuedTaskId: submitted && submitted.task ? submitted.task.id : null,
                bridgeStatus: submitted.bridgeStatus,
                evidenceRefs: task.evidenceRefs || [],
                acceptanceCriteria: task.acceptanceCriteria || [],
                verificationRequired: true
              }
            });
            knownIds.add(markerId);
          } catch (error) {
            try {
              await api.remember({
                id: markerId + ":dispatch-error",
                source: "system",
                npcId: agent.npcId,
                roleId: agent.roleId,
                domain: agent.domain,
                kind: "diagnosis",
                status: "dispatch-failed",
                summary: "No se pudo encolar: " + task.goal,
                evidence: { sessionId: report.sessionId, issueCode: task.issueCode, error: String(error && error.message || error).slice(0,240) }
              });
            } catch (_) {}
            task.status = "dispatch-failed";
          }
        }
      }
    }
    return intelligence;
  }

  function legacyPerformanceDiagnosis(report, summary) {
    const samples = Array.isArray(report.samples) ? report.samples : [];
    const targetFps = finite(summary.targetFps) || 60;
    const frameBudgetMs = 1000 / targetFps;
    const p95Values = valuesAt(samples,"frameTiming.p95Ms");
    const fpsValues = valuesAt(samples,"fps");
    const p95Median = finite(summary.frameTimeMs && summary.frameTimeMs.p95Median) ?? median(p95Values);
    const candidates = [
      {id:"world-update",label:"Actualización del mundo",source:"CPU del juego",values:valuesAt(samples,"cpu.worldUpdateMs")},
      {id:"render-preparation",label:"Preparación de gráficos",source:"CPU del motor",values:valuesAt(samples,"cpu.renderCpuMs")},
      {id:"gpu-frame",label:"Procesamiento gráfico",source:"GPU medida",values:valuesAt(samples,"gpu.frameMs")}
    ].map(item=>({
      id:item.id,label:item.label,source:item.source,
      medianMs:median(item.values),
      maximumMs:item.values.length?Math.max(...item.values):null,
      sampleCount:item.values.length,
      budgetSharePercent:median(item.values)===null?null:Number((median(item.values)/frameBudgetMs*100).toFixed(1))
    })).filter(item=>item.medianMs!==null).sort((a,b)=>b.medianMs-a.medianMs);
    const hasFrameDrops=(p95Median!==null&&p95Median>frameBudgetMs*1.2)||
      (fpsValues.length&&Math.min(...fpsValues)<targetFps*.8);
    const leading=candidates.find(item=>item.medianMs>=frameBudgetMs*.12)||null;
    const phases=Array.isArray(summary.worldPhaseHotspots)?summary.worldPhaseHotspots:[];
    const worstMoments=samples.map(sample=>{
      const p95=finite(sample.frameTiming&&sample.frameTiming.p95Ms);
      const fps=finite(sample.fps);
      const max=finite(sample.frameTiming&&sample.frameTiming.maxMs);
      const score=Math.max(p95===null?0:p95/frameBudgetMs,fps&&fps>0?targetFps/fps*.85:0,max===null?0:max/frameBudgetMs*.35);
      return {capturedAt:sample.capturedAt||null,fps,p95Ms:p95,p99Ms:finite(sample.frameTiming&&sample.frameTiming.p99Ms),
        maxFrameMs:max,score,location:sample.playerPosition||null,lighting:sample.atmosphere?(finite(sample.atmosphere.night)>=.55?"Noche":"Día"):null,topPhase:null};
    }).filter(item=>item.score>=1.15).sort((a,b)=>b.score-a.score).slice(0,8);
    const longTasks=Array.isArray(report.longTasks)?report.longTasks:[];
    const runtimeErrors=Array.isArray(report.runtimeErrors)?report.runtimeErrors:[];
    const anomalies=Array.isArray(report.anomalies)?report.anomalies:[];
    const primaryBottleneck=hasFrameDrops&&leading?{
      ...leading,confidence:"baja",explanation:"Es la parte con más tiempo medido; debe comprobarse con otra partida comparable."
    }:null;
    const coverage=finite(summary.sampleCoverage&&summary.sampleCoverage.coverageRate);
    const enough=samples.length>=5&&p95Median!==null;
    return {
      schemaVersion:1,
      status:!enough?"insufficient-data":hasFrameDrops?"needs-attention":"no-major-drop-observed",
      headline:!enough?"Faltan datos para localizar la causa":!hasFrameDrops?"No se observa una caída importante en esta partida":primaryBottleneck?"Principal pista: "+primaryBottleneck.label:"Se detectan tirones, pero falta evidencia para atribuirlos",
      explanation:!enough?"Este informe antiguo conserva las lecturas, pero no reúne suficientes muestras para localizar el origen.":hasFrameDrops?"Las pistas se ordenan por tiempo medido; una coincidencia no demuestra por sí sola la causa.":"Las lecturas disponibles no muestran una caída importante del ritmo de fotogramas.",
      targetFps,frameBudgetMs,sampleCount:samples.length,coverageRate:coverage,confidence:"baja",primaryBottleneck,
      rankedStages:candidates,phaseCosts:phases,worstMoments,
      longTasks:{supported:summary.longTasks&&summary.longTasks.supported===true,count:longTasks.length,maximumMs:longTasks.length?Math.max(...longTasks.map(item=>finite(item.durationMs)||0)):null,top:longTasks.slice(0,8)},
      runtimeErrors:{count:runtimeErrors.length,recent:runtimeErrors.slice(-12)},
      anomalies:{count:anomalies.length,criticalCount:anomalies.filter(item=>item.severity==="critical").length,worst:anomalies.slice(0,8)},
      firstAction:primaryBottleneck?"Revisar «"+primaryBottleneck.label+"» en la misma zona, sin bajar la calidad gráfica.":"Repetir la misma ruta con más mediciones y comparar el tramo donde aparezcan los tirones.",
      limitations:["Informe de una versión anterior: el desglose detallado por fases puede no estar disponible."]
    };
  }

  function renderPerformanceDiagnosis(report, summary) {
    const diagnosis = summary.performanceDiagnosis || legacyPerformanceDiagnosis(report,summary);
    const headline=$("wbDiagnosisHeadline"), explanation=$("wbDiagnosisExplanation");
    const confidence=$("wbDiagnosisConfidence"), facts=$("wbDiagnosisFacts");
    const stageHost=$("wbDiagnosisStages"), momentsHost=$("wbDiagnosisMoments");
    const actionHost=$("wbDiagnosisAction"), evidenceHost=$("wbDiagnosisEvidence");
    if(!headline||!explanation||!confidence||!facts||!stageHost||!momentsHost||!actionHost||!evidenceHost)return diagnosis;
    headline.textContent=diagnosis.headline||"Diagnóstico no disponible";
    explanation.textContent=diagnosis.explanation||"No hay una explicación disponible para estas mediciones.";
    const status=diagnosis.status==="needs-attention"?"Hay bajones que revisar":
      diagnosis.status==="no-major-drop-observed"?"Sin caída importante observada":"Faltan mediciones";
    confidence.className="wb-diagnosis-confidence "+(diagnosis.status==="needs-attention"?"wb-diagnosis-needs-attention":diagnosis.status==="no-major-drop-observed"?"wb-diagnosis-no-major-drop-observed":"wb-diagnosis-insufficient-data");
    confidence.textContent=(diagnosis.confidence==="media"?"Pista con varias lecturas":"Orientativo") + " · " + status;
    const coverage=finite(diagnosis.coverageRate);
    facts.innerHTML=[
      '<span><strong>'+esc(fmt(diagnosis.sampleCount,0))+'</strong><small>lecturas</small></span>',
      '<span><strong>'+esc(diagnosis.frameBudgetMs===null?"—":fmt(diagnosis.frameBudgetMs,1)+" ms")+'</strong><small>tiempo disponible por imagen</small></span>',
      '<span><strong>'+esc(coverage===null?"—":fmt(coverage*100,0)+"%")+'</strong><small>cobertura de la partida</small></span>'
    ].join("");
    const stages=Array.isArray(diagnosis.rankedStages)?diagnosis.rankedStages:[];
    stageHost.innerHTML=stages.length?stages.slice(0,4).map(item=>{
      const value=finite(item.medianMs), share=finite(item.budgetSharePercent);
      const width=share===null?0:Math.max(2,Math.min(100,share));
      const detail=(value===null?"Sin medir":fmt(value,2)+" ms de mediana")+
        (item.maximumMs===null||item.maximumMs===undefined?"":" · pico "+fmt(item.maximumMs,2)+" ms")+
        (item.sampleCount===null||item.sampleCount===undefined?"":" · "+fmt(item.sampleCount,0)+" lecturas");
      return '<article class="wb-diagnosis-stage"><div><strong>'+esc(item.label||"Medición")+'</strong><span>'+esc(value===null?"Sin medir":fmt(value,2)+" ms")+'</span></div>'+
        '<div class="wb-diagnosis-track"><i style="width:'+width.toFixed(1)+'%"></i></div><small>'+esc(detail)+'</small></article>';
    }).join(""):'<p class="wb-diagnosis-empty">No se pudo medir el tiempo de los sistemas internos en esta partida.</p>';
    const moments=Array.isArray(diagnosis.worstMoments)?diagnosis.worstMoments:[];
    momentsHost.innerHTML=moments.length?moments.slice(0,3).map((item,index)=>{
      const date=item.capturedAt&&Number.isFinite(Date.parse(item.capturedAt))
        ?new Date(item.capturedAt).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",second:"2-digit"}):"Hora no disponible";
      const location=item.location||{};
      const island=finite(location.islandIndex);
      const place=island!==null?"Isla "+(island+1):"Zona no identificada";
      const coords=finite(location.x)!==null&&finite(location.z)!==null?" · X "+fmt(location.x,1)+" / Z "+fmt(location.z,1):"";
      const phase=item.topPhase&&item.topPhase.label?" · "+item.topPhase.label:"";
      return '<article class="wb-diagnosis-moment"><span class="wb-diagnosis-moment-number">'+(index+1)+'</span><div><strong>'+esc(date)+' · '+esc(place)+'</strong><small>'+esc(item.fps===null||item.fps===undefined?"FPS sin medir":fmt(item.fps,0)+" FPS")+
        (item.p95Ms===null||item.p95Ms===undefined?"":" · "+fmt(item.p95Ms,1)+" ms")+
        (item.lighting?" · "+esc(item.lighting):"")+'</small><small>'+esc((phase||"")+coords)+'</small></div></article>';
    }).join(""):'<p class="wb-diagnosis-empty">No se han encontrado tramos claramente lentos en las muestras guardadas. Esto no descarta otros errores del juego.</p>';
    actionHost.innerHTML='<strong>Primer paso recomendado</strong><p>'+esc(diagnosis.firstAction||"Comparar esta sesión con otra partida equivalente.")+'</p>';
    const phaseCosts=Array.isArray(diagnosis.phaseCosts)?diagnosis.phaseCosts:[];
    const longTasks=diagnosis.longTasks&&Array.isArray(diagnosis.longTasks.top)?diagnosis.longTasks.top:[];
    const errors=diagnosis.runtimeErrors&&Array.isArray(diagnosis.runtimeErrors.recent)?diagnosis.runtimeErrors.recent:[];
    const anomalies=diagnosis.anomalies||{};
    const limitations=Array.isArray(diagnosis.limitations)?diagnosis.limitations:[];
    const phaseHtml=phaseCosts.length?'<h4>Fases internas más costosas</h4><ul>'+phaseCosts.slice(0,10).map(item=>
      '<li><strong>'+esc(item.label||item.id||"Fase")+'</strong> · media '+esc(item.meanMs===null?"sin medir":fmt(item.meanMs,2)+" ms")+
      ' · pico '+esc(item.maxMs===null?"sin medir":fmt(item.maxMs,2)+" ms")+'</li>').join("")+'</ul>':'';
    const tasksHtml=longTasks.length?'<h4>Tareas largas del navegador</h4><ul>'+longTasks.slice(0,6).map(item=>
      '<li>'+esc(item.durationMs===null?"Duración desconocida":fmt(item.durationMs,1)+" ms")+
      ' · '+esc(item.capturedAt||"Hora no disponible")+
      (Array.isArray(item.attribution)&&item.attribution.length?" · "+esc(item.attribution.map(row=>row.name||row.containerName||"recurso").join(", ")):"")+'</li>').join("")+'</ul>':'';
    const errorsHtml=errors.length?'<h4>Errores y recursos que fallaron</h4><ul>'+errors.slice(0,8).map(item=>
      '<li><strong>'+esc(item.kind||"Error")+'</strong> · '+esc(item.message||"Sin mensaje")+
      (item.resourcePath?" · "+esc(item.resourcePath):item.source?" · "+esc(item.source):"")+
      (finite(item.line)!==null?" · línea "+esc(item.line):"")+'</li>').join("")+'</ul>':'';
    const anomalyText='<p>'+esc(fmt(anomalies.count||0,0))+' avisos de rendimiento · '+esc(fmt(anomalies.criticalCount||0,0))+' graves.</p>';
    const limitationHtml=limitations.length?'<h4>Qué no se pudo medir</h4><ul>'+limitations.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul>':'';
    const startup=summary.startupScriptLoads&&typeof summary.startupScriptLoads==="object"?summary.startupScriptLoads:null;
    const startupRows=startup&&Array.isArray(startup.slowest)?startup.slowest:[];
    const startupStatus=startup
      ?fmt(startup.count||0,0)+" scripts · "+fmt(startup.failed||0,0)+" fallidos · "+fmt(startup.cached||0,0)+" caché · "+fmt(startup.network||0,0)+" red"
      :"No disponible en este informe";
    const startupHtml='<h4>Arranque del motor 3D</h4><p>'+esc(startupStatus)+'</p>'+
      (startupRows.length?'<ul>'+startupRows.map(item=>{
        const cache=item.cacheStatus==="cached"?"caché":item.cacheStatus==="network"?"red":"origen no determinado";
        const transfer=finite(item.transferSize);
        return '<li><strong>'+esc(item.label||item.url||"Script")+'</strong> · '+esc(item.durationMs===null?"tiempo no disponible":fmt(item.durationMs,1)+" ms")+
          ' · '+esc(cache)+(transfer===null?"":' · '+esc(fmt(transfer/1024,1)+" KiB transferidos"))+
          (item.ok===false?' · fallo: '+esc(item.reason||"sin detalle"):"")+'</li>';
      }).join("")+'</ul>':'<p class="wb-diagnosis-empty">No se registraron cargas de scripts Babylon en esta sesión.</p>');
    evidenceHost.innerHTML=phaseHtml+tasksHtml+errorsHtml+startupHtml+anomalyText+limitationHtml+
      '<p class="wb-diagnosis-note">'+esc(diagnosis.interpretationNote||"Las mediciones orientan la revisión; no deben sumarse los tiempos de sistemas que trabajan al mismo tiempo.")+'</p>';
    return diagnosis;
  }

  function renderReport(report,sourceLabel,previousReport=null,intelligence=null) {
    latestReport = Object.assign({}, report, { specialistIntelligence: intelligence || null, observerPatrol: latestPatrolIntelligence || null });
    $("wbReportExport").disabled = false;
    $("wbReportCopy").disabled = false;
    $("wbReportExportFull").disabled = false;
    const samples = Array.isArray(report.samples) ? report.samples : [];
    const summary = report.summary || {};
    const fps = summary.fps || {};
    const frame = summary.frameTimeMs || {};
    const coverage = summary.sampleCoverage || {};
    const cpu = summary.cpu || {};
    const memory = summary.memory || {};
    const gpuProfiler = summary.gpuProfilerEnabled === true;
    const p95 = finite(frame.p95Median) ?? median(valuesAt(samples,"frameTiming.p95Ms"));
    const p99 = finite(frame.p99Median) ?? median(valuesAt(samples,"frameTiming.p99Ms"));
    const avgFps = finite(fps.average) ?? (valuesAt(samples,"fps").length ? valuesAt(samples,"fps").reduce((a,b)=>a+b,0)/valuesAt(samples,"fps").length : null);
    const minFps = finite(fps.minimum) ?? (valuesAt(samples,"fps").length ? Math.min(...valuesAt(samples,"fps")) : null);
    const dayNight = summary.lightingConditions || {};
    const dayPerformance = dayNight.day || {};
    const nightPerformance = dayNight.night || {};
    const hasDayNightComparison = Number(dayPerformance.sampleCount)>0 && Number(nightPerformance.sampleCount)>0;
    const dayAverage = finite(dayPerformance.fpsAverage);
    const nightAverage = finite(nightPerformance.fpsAverage);
    const nightDropPercent = hasDayNightComparison && dayAverage!==null && dayAverage>0 && nightAverage!==null
      ? Number(((dayAverage-nightAverage)/dayAverage*100).toFixed(1)) : null;
    const maxFrame = finite(frame.worstFrameMax) ?? Math.max(0,...valuesAt(samples,"frameTiming.maxMs"));
    const meshCounts = valuesAt(samples,"scene.meshCount");
    const vertices = valuesAt(samples,"scene.totalVertices");
    const renderCpu = finite(cpu.renderPreparationMedianMs) ?? median(valuesAt(samples,"cpu.renderCpuMs"));
    const worldCpu = finite(cpu.worldUpdateMedianMs) ?? median(valuesAt(samples,"cpu.worldUpdateMs"));
    const gpuValues = valuesAt(samples,"gpu.frameMs");
    const grass = valuesAt(samples,"subsystems.grassInstances");
    const shadows = valuesAt(samples,"subsystems.activeWorldShadowCasters");
    const water = valuesAt(samples,"subsystems.waterUpdateMs");
    const targetValues = valuesAt(samples,"targetFps");
    const longTasks = Array.isArray(report.longTasks) ? report.longTasks : [];
    const startTime = Date.parse(report.startedAt || "");
    const preStartTasks = longTasks.filter(task=>Number.isFinite(Date.parse(task.capturedAt)) && Number.isFinite(startTime) && Date.parse(task.capturedAt)<startTime);
    const inGameTasks = longTasks.filter(task=>!preStartTasks.includes(task));
    const preStartDuration = preStartTasks.reduce((sum,task)=>sum+(finite(task.durationMs)||0),0);
    const inGameDuration = inGameTasks.reduce((sum,task)=>sum+(finite(task.durationMs)||0),0);
    const preStartMax = Math.max(0,...preStartTasks.map(task=>finite(task.durationMs)||0));
    const drawCallsSemantics = samples.map(sample=>sample.scene&&sample.scene.drawCallsCounterSemantics).filter(Boolean);
    const drawCallsUnverified = !drawCallsSemantics.length || drawCallsSemantics.some(value=>/unclassified|unverified/i.test(String(value)));
    const dynamicReasons = samples.map(sample=>sample.scene&&sample.scene.meshSelectionDynamicReasons).find(Boolean) || {};
    const dynamicMeshCount = median(valuesAt(samples,"scene.meshSelectionDynamicMeshCount"));
    const dynamicFilterMaxMs = Math.max(0,...valuesAt(samples,"scene.meshSelectionDynamicFilterMaxMs"));
    const anomalies = Array.isArray(report.anomalies) ? report.anomalies : [];
    const criticalAnomalies = finite(summary.criticalAnomalyEvents) ?? anomalies.filter(item=>item.severity==="critical").length;
    const runtimeErrors = Array.isArray(report.runtimeErrors) ? report.runtimeErrors.length : 0;
    const gpuRenderer = samples.map(sample=>sample.scene&&sample.scene.gpuRenderer).find(Boolean) || "No identificado";
    const qualityProfile = samples.map(sample=>sample.scene&&sample.scene.graphicsProfile).find(Boolean) || "No informado";
    const gpuName = /Adreno\s*(?:\(TM\)\s*)?\d+/i.exec(gpuRenderer)?.[0] || gpuRenderer;
    const status = report.status==="interrupted" ? "Interrumpida" : report.status==="active" ? "En curso" : "Finalizada";
    const reason = report.endReason==="pagehide" ? "La pestaña o el juego pasó a segundo plano antes de cerrar la sesión normalmente." :
      report.endReason==="game-stopped" ? "La partida terminó con normalidad." : report.endReason ? "Motivo de cierre: "+report.endReason : "No se registró el motivo del cierre.";
    const coverageRate = finite(coverage.coverageRate);
    const duration = finite(summary.durationSeconds) ?? (startTime && Date.parse(report.finishedAt||"") ? (Date.parse(report.finishedAt)-startTime)/1000 : null);
    const grassMin = grass.length ? Math.min(...grass) : null;
    const grassMax = grass.length ? Math.max(...grass) : null;
    const grassGrowth = grassMin && grassMax && grassMax>grassMin ? ((grassMax/grassMin)-1)*100 : null;
    const meshFirst = meshCounts.length ? meshCounts[0] : null;
    const meshLast = meshCounts.length ? meshCounts[meshCounts.length-1] : null;
    const vertexMax = vertices.length ? Math.max(...vertices) : null;
    const shadowMax = shadows.length ? Math.max(...shadows) : null;
    const waterMax = water.length ? Math.max(...water) : null;
    const worldInspection = report.finalWorldInspection || null;
    const noWorldSnapshot = !worldInspection || worldInspection.mode === "on-demand-only" || ["failed","unavailable"].includes(worldInspection.status);
    const reportingImpact = summary.reportingImpact || {};
    const framePacing = summary.framePacing || {};
    const noGpu = gpuValues.length===0 || !gpuProfiler;
    const targetMin = targetValues.length ? Math.min(...targetValues) : null;
    const targetMax = targetValues.length ? Math.max(...targetValues) : null;
    const mainVerdict = (minFps!==null&&minFps<40) || (p95!==null&&p95>30) ? "La fluidez necesita atención" :
      p95!==null && p95>20 ? "Hay tirones y pérdida de estabilidad" : "No se detecta una caída grave en este registro";
    const mainBody = [
      "La partida registró "+(avgFps===null?"sin medición":fmt(avgFps,1)+" FPS")+" de media y llegó a "+fmt(minFps,0)+" FPS en su peor lectura.",
      "La mediana del percentil 95 por ventana fue "+(p95===null?"sin medir":fmtMs(p95))+". Para mantener 60 FPS buscamos no superar 16,7 ms.",
      "Esto confirma falta de estabilidad en varios tramos; no identifica por sí solo si la causa final es CPU o GPU."
    ];
    renderCard("wbReportVerdict","RESULTADO DE LA PARTIDA",mainVerdict,mainBody,"wb-report-primary");
    renderCard("wbReportDevice","DISPOSITIVO Y MOTOR",gpuName,[
      "Backend: "+(samples.map(sample=>sample.scene&&sample.scene.engineBackend).find(Boolean)||"no informado")+". Perfil gráfico: "+qualityProfile+".",
      "Objetivo de refresco observado: "+(targetMin!==null&&targetMax!==null?fmt(targetMin,0)+"–"+fmt(targetMax,0)+" FPS":"sin datos")+"; el objetivo cambió durante la sesión.",
      "El identificador Adreno procede del renderizador del navegador; el informe no verifica por sí solo el modelo comercial del teléfono."
    ]);
    renderCard("wbReportIntegrity","FIABILIDAD DE LOS DATOS",status,[
      fmt(samples.length,0)+" muestras en "+fmt(duration,0)+" segundos; cobertura registrada: "+(coverageRate===null?"no calculada":fmt(coverageRate*100,1)+"%")+".",
      report.endReason==="pagehide" ? reason : "Cierre: "+status+".",
      "Anomalías de rendimiento: "+fmt(anomalies.length,0)+"; graves: "+fmt(criticalAnomalies,0)+". Errores JavaScript: "+runtimeErrors+". Cero errores de código no descarta fallos visuales, físicos o de navegación."
    ]);
    $("wbReportMetrics").innerHTML =
      metricCard("FPS medios",fmt(avgFps,1),"Media de toda la partida")+
      metricCard("FPS mínimos",fmt(minFps,0),"Peor lectura registrada")+
      metricCard("Fluidez",p95===null?"Sin medir":fmt(p95,1)+" ms","Tiempo de fotograma p95");
    $("wbReportState").innerHTML = '<strong>'+esc(sourceLabel||"Informe local")+'</strong><span>'+esc(niceDate(report.startedAt))+' · '+esc(report.gameBuild||"versión desconocida")+' · '+esc(status)+'</span>';
    $("wbReportMeta").textContent = "Partida "+esc(niceDate(report.startedAt))+" · "+fmt(samples.length,0)+" mediciones guardadas.";
    const quickDiagnosis = summary.performanceDiagnosis || null;
    const quickTitle = quickDiagnosis && quickDiagnosis.headline
      ? quickDiagnosis.headline
      : avgFps===null ? "No hay mediciones suficientes"
        : p95!==null && p95>(1000/(finite(summary.targetFps)||60))*1.2
          ? "La partida tuvo bajones de fluidez" : "No se observa una caída importante";
    const quickLines = [];
    quickLines.push(avgFps===null ? "No se pudo calcular la media de FPS." : "Media: "+fmt(avgFps,1)+" FPS · mínimo: "+fmt(minFps,0)+" FPS.");
    if(quickDiagnosis && quickDiagnosis.primaryBottleneck && quickDiagnosis.primaryBottleneck.label)
      quickLines.push("Principal pista: "+quickDiagnosis.primaryBottleneck.label+".");
    const dialogueEvidence = summary.npcDialogue || {};
    if(Number(dialogueEvidence.sampleCount)>0) {
      quickLines.push("Diálogos: "+fmt(dialogueEvidence.bubblesStarted,0)+" iniciados · "+fmt(dialogueEvidence.projectionSuccesses,0)+" textos colocados en pantalla.");
    } else {
      quickLines.push("Diálogos: sin mediciones en esta partida.");
    }
    if(runtimeErrors>0)quickLines.push(fmt(runtimeErrors,0)+" errores registrados.");
    if(reportingImpact.captureMode)quickLines.push("Grabador: "+reportingImpact.captureMode+" · lectura P95 "+fmtMs(reportingImpact.sampleReadP95Ms)+" · "+fmt(reportingImpact.timeoutFallbackSamples,0)+" muestras forzadas por timeout · snapshot P95 "+fmtMs(reportingImpact.healthSnapshotReadP95Ms)+" · "+fmt(reportingImpact.idleBudgetSkips,0)+" ventanas cortas omitidas.");
    if(worldInspection)quickLines.push("Inspección del mundo: "+(worldInspection.status==="captured"?"capturada":worldInspection.status==="failed"?"fallida":worldInspection.status==="unavailable"?"no disponible":"estado no registrado")+" · "+(worldInspection.mode==="automatic-post-session-idle"?"automática al finalizar":worldInspection.mode||"modo no indicado")+" · duración "+fmtMs(worldInspection.captureDurationMs)+".");
    if(anomalies.length>0)quickLines.push(fmt(anomalies.length,0)+" avisos de rendimiento.");
    const loaf=summary.longAnimationFrameDiagnostics||{};
    if(loaf.supported)quickLines.push("Long Animation Frames: "+fmt(loaf.count,0)+" · máximo "+fmtMs(loaf.maximumDurationMs)+" · bloqueo acumulado "+fmtMs(loaf.totalBlockingDurationMs)+(loaf.scripts&&loaf.scripts.length?" · principal script: "+loaf.scripts[0].source:"")+".");
    const heapGrowth=finite(summary.memory&&summary.memory.jsHeapGrowthMBPerMinute);
    if(heapGrowth!==null)quickLines.push("Memoria JavaScript: crecimiento estimado "+fmt(heapGrowth,2)+" MB/min; interpretar con varias muestras y teniendo en cuenta la recogida de basura.");
    if(report.recoveredFromEmergency)quickLines.push("Informe recuperado automáticamente al cerrar el juego.");
    $("wbQuickReadTitle").textContent = quickTitle;
    $("wbQuickReadBody").textContent = quickLines.join(" ");
    $("wbReportActions").innerHTML = [
      noGpu ? reportFinding("critical","Medir la GPU en una ejecución controlada","No hay tiempos GPU en este informe. Repetir una ruta idéntica con el perfilador Babylon activado; no cambiar la calidad gráfica.") : "",
      preStartTasks.length ? reportFinding("critical","Separar el bloqueo de arranque","Antes de empezar a medir hubo "+preStartTasks.length+" tareas largas que suman "+fmt(preStartDuration,0)+" ms; la mayor duró "+fmt(preStartMax,0)+" ms. Auditar carga inicial, texturas, GLB y compilación de shaders.") : "",
      grassGrowth!==null ? reportFinding("warning","Revisar la creación de hierba y vegetación","Las instancias registradas pasaron de "+fmt(grassMin,0)+" a "+fmt(grassMax,0)+" (+"+fmt(grassGrowth,0)+"%). Comprobar generación repetida por zonas y liberación de lotes; el aumento no demuestra por sí solo duplicados.") : "",
      renderCpu!==null||worldCpu!==null ? reportFinding("warning","Perfilar la preparación del fotograma en CPU","Medianas: preparación de render "+fmtMs(renderCpu)+" y actualización del mundo "+fmtMs(worldCpu)+". Separar lógica, selección de mallas, sombras y preparación de render.") : "",
      noWorldSnapshot ? reportFinding("warning","La inspección automática del mundo no quedó disponible",worldInspection && worldInspection.reason ? worldInspection.reason : "Esta partida no contiene una captura final utilizable. Revisa la API de inspección y conserva una inspección manual para investigar el problema.") : "",
      report.status==="interrupted" ? reportFinding("warning","Repetir una sesión completa","El informe terminó interrumpido y su cobertura es "+(coverageRate===null?"desconocida":fmt(coverageRate*100,1)+"%")+". Para comparar optimizaciones, completar la misma ruta y no cambiar de aplicación.") : ""
    ].filter(Boolean).join("") || '<p>No hay una acción urgente derivada de estos datos.</p>';
    const findings = [
      reportFinding(p95!==null&&p95>20?"critical":"info","Ritmo de fotogramas","p95 mediano: "+fmtMs(p95)+"; p99 mediano: "+fmtMs(p99)+"; peor fotograma: "+fmtMs(maxFrame)+"."),
      reportFinding("warning","Carga de escena","Mallas: "+fmt(meshFirst,0)+" al inicio y "+fmt(meshLast,0)+" al final; vértices máximos: "+fmt(vertexMax===null?null:vertexMax/1e6,2)+" millones; jerarquías y materiales aún requieren inspección detallada."),
      reportFinding("info","Hierba y sombras","Hierba: "+fmt(grassMin,0)+"–"+fmt(grassMax,0)+" instancias; emisores de sombra: hasta "+fmt(shadowMax,0)+". Agua: pico de actualización "+fmtMs(waterMax)+"."),
      reportFinding("info","Selección de mallas dinámicas","El sistema clasifica unas "+fmt(dynamicMeshCount,0)+" mallas como dinámicas. Motivos registrados: "+Object.entries(dynamicReasons).map(([key,value])=>key+" "+fmt(value,0)).slice(0,4).join(" · ")+". Coste máximo del filtro: "+fmtMs(dynamicFilterMaxMs)+"."),
      reportFinding("info","Tareas largas durante el juego","Antes de iniciar: "+fmt(preStartTasks.length,0)+" tareas / "+fmt(preStartDuration,0)+" ms. Durante la sesión: "+fmt(inGameTasks.length,0)+" tareas / "+fmt(inGameDuration,0)+" ms."),
      reportFinding(drawCallsUnverified?"warning":"info","Contador de llamadas de dibujo",drawCallsUnverified?"El campo drawCallsCounterSemantics indica que su significado no está clasificado o verificado. No se usa para decidir qué optimizar hasta calibrar el contador.":"El informe incluye una clasificación del contador; aun así se debe contrastar con el perfilador de Babylon."),
      reportFinding(Number(framePacing.windowsOverBudget)>0?"warning":"info","Cumplimiento del presupuesto de fotograma",
        fmt(framePacing.windowsWithinBudget,0)+" de "+fmt(framePacing.sampledWindows,0)+" ventanas cumplieron "+fmtMs(framePacing.frameBudgetMs)+
        " ("+fmt(framePacing.compliancePercent,1)+"%). Ventanas >150%: "+fmt(framePacing.windowsOver150PercentBudget,0)+
        "; >300%: "+fmt(framePacing.windowsOver300PercentBudget,0)+"."),
      reportFinding("info","Coste del propio informe",
        "Captura "+(reportingImpact.captureMode||"legacy")+"; lectura P50/P95/máxima: "+
        fmtMs(reportingImpact.sampleReadMedianMs)+" / "+fmtMs(reportingImpact.sampleReadP95Ms)+" / "+
        fmtMs(reportingImpact.sampleReadMaximumMs)+". Snapshot de salud P95: "+fmtMs(reportingImpact.healthSnapshotReadP95Ms)+"; sensores de subsistema P95: "+fmtMs(reportingImpact.subsystemSnapshotReadP95Ms)+". Muestras por timeout: "+fmt(reportingImpact.timeoutFallbackSamples,0)+". Tiempo total leyendo diagnósticos: "+
        fmtMs(reportingImpact.totalSampleReadMs)+"; ventanas cortas omitidas: "+
        fmt(reportingImpact.idleBudgetSkips,0)+". Inspección final del mundo: "+fmtMs(reportingImpact.worldInspectionCaptureMs)+". El grabador no instala callbacks por fotograma.")
    ].join("");
    $("wbReportFindings").innerHTML = findings;
    renderPerformanceDiagnosis(report,summary);
    renderWorldEvidence(report.finalWorldInspection && report.finalWorldInspection.mode !== "on-demand-only" ? report.finalWorldInspection : null);
    renderSpecialistIntelligence(intelligence);
    reportComparison(report,previousReport);
    renderCorrelations(report,{p95,renderCpu,worldCpu,gpuValues,grass,shadows,meshCounts,vertices});
    $("wbReportJson").textContent = JSON.stringify(latestReport,null,2);
    $("wbReportVerdict").insertAdjacentHTML("beforeend",sparkline(samples));
  }

  function openDb() {
    return new Promise((resolve,reject)=>{
      if (!window.indexedDB) return reject(new Error("IndexedDB no está disponible en este navegador."));
      const request = indexedDB.open(DB_NAME,DB_VERSION);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error("No se pudo abrir el historial local."));
      request.onblocked=()=>reject(new Error("El historial está ocupado por otra pestaña."));
      request.onupgradeneeded=()=>{
        const db=request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE,{keyPath:"sessionId"});
      };
    });
  }

  function reportUpdatedAt(report) {
    for (const key of ["lastUpdatedAt", "finishedAt", "startedAt"]) {
      const value = Date.parse(report && report[key] || "");
      if (Number.isFinite(value)) return value;
    }
    return 0;
  }

  function sortReportsNewestFirst(reports) {
    return reports.sort((a, b) => {
      const updatedDifference = reportUpdatedAt(b) - reportUpdatedAt(a);
      if (updatedDifference) return updatedDifference;
      const startDifference = Date.parse(b && b.startedAt || "") - Date.parse(a && a.startedAt || "");
      return Number.isFinite(startDifference) ? startDifference : 0;
    });
  }

  function readRecoveryReport() {
    try {
      const raw = window.localStorage && window.localStorage.getItem(RECOVERY_STORAGE_KEY);
      if (!raw) return null;
      const envelope = JSON.parse(raw);
      const report = envelope && envelope.report;
      if (!report || !report.sessionId || !report.startedAt || !Array.isArray(report.samples)) return null;
      report.recoveredFromEmergency = true;
      report.recoverySavedAt = envelope.savedAt || report.recovery && report.recovery.capturedAt || null;
      return report;
    } catch (_) {
      return null;
    }
  }

  async function persistRecoveredReport(report) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        const request = store.get(report.sessionId);
        request.onsuccess = () => {
          const existing = request.result;
          if (!existing || reportUpdatedAt(report) >= reportUpdatedAt(existing)) store.put(report);
        };
        request.onerror = () => reject(request.error || new Error("No se pudo reconciliar el informe recuperado."));
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error("Falló la reconciliación del informe recuperado."));
        tx.onabort = () => reject(tx.error || new Error("Se canceló la reconciliación del informe recuperado."));
      });
    } finally {
      db.close();
    }
  }

  function clearRecoveryReport(report) {
    try {
      const raw = window.localStorage && window.localStorage.getItem(RECOVERY_STORAGE_KEY);
      if (!raw) return;
      const envelope = JSON.parse(raw);
      if (envelope && envelope.report && envelope.report.sessionId === report.sessionId) {
        window.localStorage.removeItem(RECOVERY_STORAGE_KEY);
      }
    } catch (_) {}
  }

  async function reconcileRecoveryReport(reports) {
    const recovered = readRecoveryReport();
    if (!recovered) return false;
    const existingIndex = reports.findIndex(report => report.sessionId === recovered.sessionId);
    const existing = existingIndex >= 0 ? reports[existingIndex] : null;
    if (existing && reportUpdatedAt(existing) > reportUpdatedAt(recovered)) {
      clearRecoveryReport(recovered);
      return false;
    }
    if (existingIndex >= 0) reports[existingIndex] = recovered;
    else reports.push(recovered);
    try {
      await persistRecoveredReport(recovered);
      clearRecoveryReport(recovered);
    } catch (_) {
      // Keep the local recovery copy; the report can still be displayed this time.
    }
    return true;
  }

  async function loadReport() {
    const state = $("wbReportState");
    state.textContent = "Leyendo el historial local de partidas…";

    // Run the external patrol fetch independently. Local reports belong to this browser
    // and must render immediately even when GitHub/raw content is slow or unavailable.
    void refreshObserverPatrolInBackground(latestReport && latestReport.gameBuild || null);

    try {
      const db = await openDb();
      let reports = [];
      try {
        if (!db.objectStoreNames.contains(STORE)) {
          state.textContent = "Todavía no hay partidas guardadas por la aplicación instalada en este dispositivo y perfil. La patrulla independiente se actualizará por separado."
          return;
        }
        reports = await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE, "readonly");
          const request = tx.objectStore(STORE).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || new Error("No se pudo leer el historial."));
        });
      } finally {
        db.close();
      }

      const recoveredLatestSession = await reconcileRecoveryReport(reports);
      sortReportsNewestFirst(reports);
      if (!reports.length) {
        state.textContent = "Todavía no hay informes de partidas guardados por la aplicación instalada en este dispositivo y perfil. Abre el juego, juega y termina una sesión normalmente; el registro aparecerá aquí. La patrulla independiente se muestra por separado."
        return;
      }

      if (latestPatrolRaw && window.ELSN_NPC_AGENT_CORE) {
        latestPatrolIntelligence = window.ELSN_NPC_AGENT_CORE.analyzeObserverPatrol(latestPatrolRaw, reports[0].gameBuild || null) || latestPatrolIntelligence;
        renderObserverPatrol(latestPatrolIntelligence);
      }

      const sourceLabel = recoveredLatestSession
        ? "Última partida recuperada del guardado de emergencia"
        : "Última partida guardada";
      // Paint the actual match report first. Specialist memory is supplementary and may take longer.
      renderReport(reports[0], sourceLabel, reports[1]||null, null);
      void buildSpecialistIntelligence(reports[0], reports[0].status === "completed", reports).then(intelligence => {
        if (!latestReport || latestReport.sessionId !== reports[0].sessionId) return;
        latestReport.specialistIntelligence = intelligence || null;
        renderSpecialistIntelligence(intelligence);
        const jsonHost = $("wbReportJson");
        if (jsonHost) jsonHost.textContent = JSON.stringify(latestReport, null, 2);
      }).catch(() => {
        renderSpecialistIntelligence(null);
      });
    } catch (error) {
      state.textContent = "No se pudo leer el historial local: " + String(error && error.message || error);
    }
  }
  async function persistImportedReport(report) {
    if (!report || !report.sessionId || !report.startedAt || !Array.isArray(report.samples)) {
      throw new Error("El informe debe incluir sessionId, startedAt y muestras para poder archivarse.");
    }
    const db = await openDb();
    let selectedReport = report;
    let saved = false;
    try {
      await new Promise((resolve,reject)=>{
        const tx = db.transaction(STORE,"readwrite");
        const store = tx.objectStore(STORE);
        const request = store.get(report.sessionId);
        request.onsuccess = () => {
          const existing = request.result;
          if (!existing || reportUpdatedAt(report) >= reportUpdatedAt(existing)) {
            store.put(report);
            saved = true;
          } else {
            selectedReport = existing;
          }
        };
        request.onerror = () => reject(request.error || new Error("No se pudo consultar si el informe ya estaba archivado."));
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error("No se pudo archivar el informe importado."));
        tx.onabort = () => reject(tx.error || new Error("Se canceló el archivo del informe importado."));
      });
    } finally {
      db.close();
    }
    return { report: selectedReport, saved };
  }

  function bindReportActions() {
    $("wbReportRefresh").addEventListener("click",loadReport);
    const exportLatestReport=()=>{
      if(!latestReport)return;
      const blob=new Blob([JSON.stringify(latestReport,null,2)],{type:"application/json"});
      const url=URL.createObjectURL(blob),link=document.createElement("a");
      link.href=url;link.download="el-sin-nombre-informe-"+(latestReport.gameBuild||"partida")+".json";
      document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    $("wbReportExport").addEventListener("click",exportLatestReport);
    $("wbReportExportFull").addEventListener("click",exportLatestReport);
    $("wbReportCopy").addEventListener("click",async()=>{
      if(!latestReport)return;
      const json=JSON.stringify(latestReport,null,2);
      try{
        if(navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){
          await navigator.clipboard.writeText(json);
        }else{
          const area=document.createElement("textarea");area.value=json;
          area.setAttribute("readonly","");area.style.position="fixed";area.style.opacity="0";
          document.body.appendChild(area);area.select();
          const copied=document.execCommand("copy");area.remove();
          if(!copied)throw new Error("El navegador no permitió copiar el informe.");
        }
        $("wbReportState").textContent="Informe completo copiado. Pégalo en tu conversación con ChatGPT.";
      }catch(error){
        $("wbReportState").textContent="No se pudo copiar el informe. Usa «Descargar informe» para guardarlo.";
      }
    });
    $("wbReportImport").addEventListener("change",async event=>{
      const file=event.target.files&&event.target.files[0];
      if(!file)return;
      try {
        const parsed=JSON.parse(await file.text());
        const candidate=Array.isArray(parsed)?parsed[0]:parsed.report||parsed;
        if(!candidate||!candidate.sessionId||!candidate.startedAt||!Array.isArray(candidate.samples))
          throw new Error("El archivo no contiene un informe completo con identificador, fecha de inicio y muestras.");
        const archived = await persistImportedReport(candidate);
        const report = archived.report;
        const intelligence = await buildSpecialistIntelligence(report, false);
        if (latestPatrolRaw && window.ELSN_NPC_AGENT_CORE) {
          latestPatrolIntelligence = window.ELSN_NPC_AGENT_CORE.analyzeObserverPatrol(latestPatrolRaw, report.gameBuild || null);
          renderObserverPatrol(latestPatrolIntelligence);
        }
        renderReport(report,"Archivo importado y guardado",null,intelligence);
        $("wbReportState").textContent = archived.saved
          ? "Informe archivado en este navegador. Seguirá disponible al volver a abrir el Inspector en este mismo navegador y perfil."
          : "Este identificador ya tenía una versión más reciente archivada; se ha conservado la versión más nueva.";
      } catch(error) {
        $("wbReportState").textContent="No se pudo abrir el JSON: "+String(error&&error.message||error);
      } finally {event.target.value="";}
    });
  }

  const LIVE_REPORT_DB_NAME="elsn-inspector-live-reports";
  const LIVE_REPORT_DB_VERSION=1;
  const LIVE_REPORT_STORE="sessions";
  let latestInspectorLiveReport=null;

  function openLiveReportDb(){
    return new Promise((resolve,reject)=>{
      if(!window.indexedDB)return reject(new Error("IndexedDB no está disponible en este navegador."));
      const request=indexedDB.open(LIVE_REPORT_DB_NAME,LIVE_REPORT_DB_VERSION);
      request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(LIVE_REPORT_STORE))db.createObjectStore(LIVE_REPORT_STORE,{keyPath:"sessionId"});};
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error("No se pudo abrir el archivo de informes del Inspector."));
    });
  }
  async function saveInspectorLiveReport(report){
    const db=await openLiveReportDb();
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(LIVE_REPORT_STORE,"readwrite");
        tx.objectStore(LIVE_REPORT_STORE).put(report);
        tx.oncomplete=resolve;
        tx.onerror=()=>reject(tx.error||new Error("No se pudo guardar el informe de esta sesión."));
        tx.onabort=()=>reject(tx.error||new Error("Se canceló el guardado del informe."));
      });
    }finally{db.close();}
  }
  async function loadInspectorLiveReports(){
    const db=await openLiveReportDb();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(LIVE_REPORT_STORE,"readonly");
        const request=tx.objectStore(LIVE_REPORT_STORE).getAll();
        request.onsuccess=()=>resolve((request.result||[]).sort((a,b)=>Date.parse(b.finishedAt||b.generatedAt||0)-Date.parse(a.finishedAt||a.generatedAt||0)));
        request.onerror=()=>reject(request.error||new Error("No se pudieron leer los informes del Inspector."));
      });
    }finally{db.close();}
  }
  function liveReportValue(value,suffix=""){
    return finite(value)===null?"Sin medir":fmt(value,2)+suffix;
  }
  function renderInspectorLiveReport(report){
    const state=$("wbLiveReportState"),host=$("wbLiveReportContent"),exportButton=$("wbLiveReportExport");
    if(!state||!host)return;
    if(!report){
      state.textContent="Todavía no hay una sesión finalizada desde este Inspector. Abre el juego en Partida, toma muestras y termina la sesión para generar el informe.";
      host.replaceChildren();if(exportButton)exportButton.disabled=true;return;
    }
    latestInspectorLiveReport=report;
    const finding=report.sessionFinding||{},latest=report.latest||{},game=latest.game||{},measurements=game.measurements||{},timing=game.frameTiming||{};
    const summary=report.summary||{};
    const heading=node("div","wb-live-report-heading");
    heading.append(node("span","wb-card-eyebrow","INFORME GENERADO DESDE PARTIDA"));
    heading.append(node("h3","",report.gameBuild?"Build "+report.gameBuild:"Sesión de juego medida"));
    heading.append(node("p","",niceDate(report.startedAt||report.sessionStartedAt)+" — "+niceDate(report.finishedAt||report.generatedAt)));
    const grid=node("div","wb-live-report-grid");
    const retention=report.sampleRetention||{};
    const visibility=report.measurementVisibility||{};
    const retainedCount=report.sampleCount??report.samples?.length??report.recentSamples?.length??0;
    const capturedCount=report.totalCapturedSampleCount??retention.totalCapturedSamples??retainedCount;
    const validCount=report.totalValidSampleCount??retention.totalValidSamples??null;
    const partialCount=report.invalidEvidenceSampleCount??retention.invalidEvidenceSamples??null;
    const droppedCount=report.droppedSampleCount??retention.droppedSamples??null;
    const excludedBackgroundMs=Number(visibility.excludedBackgroundDurationMs);
    const activeDuration=visibility.activeDurationSeconds??summary.durationSeconds??null;
    const metrics=[
      ["Muestras conservadas",String(retainedCount)],
      ["Lecturas capturadas",String(capturedCount)],
      ["Muestras válidas totales",validCount===null?"Sin dato":String(validCount)],
      ["Lecturas parciales",partialCount===null?"Sin dato":String(partialCount)],
      ["Muestras descartadas",droppedCount===null?"Sin dato":String(droppedCount)],
      ["FPS medios",liveReportValue(summary.averageFps??summary.fps?.average??measurements.fps)],
      ["Frame time p95",liveReportValue(summary.medianP95Ms??finding.medianP95Ms??timing.p95Ms," ms")],
      ["Frame time p99",liveReportValue(summary.medianP99Ms??finding.medianP99Ms??timing.p99Ms," ms")],
      ["CPU · mundo",liveReportValue(summary.worldUpdateMedianMs??finding.medianWorldUpdateMs??measurements.worldUpdateMs," ms")],
      ["CPU · render",liveReportValue(summary.renderCpuMedianMs??finding.medianRenderCpuMs??measurements.renderCpuMs," ms")],
      ["GPU · fotograma",liveReportValue(summary.gpuFrameMedianMs??finding.medianGpuFrameMs??measurements.gpuFrameMs," ms")],
      ["Tiempo medido",liveReportValue(activeDuration," s")],
      ["Tiempo en segundo plano excluido",Number.isFinite(excludedBackgroundMs)?liveReportValue(excludedBackgroundMs/1000," s"):"Sin dato"]
    ];
    for(const [label,value] of metrics){const item=node("div","wb-live-report-metric");item.append(node("span","",label),node("strong","",value));grid.append(item);}
    const coverage=node("p","wb-live-report-coverage");
    const coverageParts=[];
    if(droppedCount===null)coverageParts.push("Este informe no contiene el detalle de retención de lecturas.");
    else if(droppedCount>0)coverageParts.push("Se conservaron "+retainedCount+" de "+capturedCount+" lecturas capturadas; "+droppedCount+" lecturas antiguas quedaron fuera de la ventana limitada de memoria.");
    else coverageParts.push("Se conservaron todas las "+capturedCount+" lecturas capturadas de esta sesión.");
    if(validCount!==null)coverageParts.push(validCount+" lecturas incluyen una ventana completa de tiempos de fotograma"+(partialCount!==null?" y "+partialCount+" se conservaron como evidencia parcial.":".") );
    if(Number.isFinite(excludedBackgroundMs)&&excludedBackgroundMs>0)coverageParts.push("Se excluyeron "+liveReportValue(excludedBackgroundMs/1000," s")+" en segundo plano para no sesgar la duración medida.");
    if(Number(visibility.backgroundPauseCount)>0)coverageParts.push("La medición se pausó "+Number(visibility.backgroundPauseCount)+" vez/veces al ocultar la pestaña.");
    coverage.textContent=coverageParts.join(" ");
    const verdict=node("div","wb-live-report-verdict");
    const title=finding.status||finding.evidenceStatus||"sin-datos-suficientes";
    verdict.append(node("strong","",title.replaceAll("-"," ")));
    verdict.append(node("p","",finding.interpretation||finding.interpretationNote||"El informe contiene las muestras y el contexto real de la sesión."));
    if(Array.isArray(finding.possibleCauses)&&finding.possibleCauses.length){
      const list=node("ul");for(const item of finding.possibleCauses)list.append(node("li","",item));verdict.append(list);
    }
    const warnings=[...(report.measurementContract?.limitations||[]),...(report.limitations||[])];
    if(warnings.length){const details=node("details","wb-live-report-caveats");details.append(node("summary","","Límites y advertencias de la medición"));const ul=node("ul");for(const item of warnings)ul.append(node("li","",item));details.append(ul);verdict.append(details);}
    host.replaceChildren(heading,grid,coverage,verdict);
    state.textContent="Informe guardado en este navegador · "+String(totalCount)+" muestras válidas · "+String(retainedCount)+" conservadas.";
    if(exportButton)exportButton.disabled=false;
  }
  async function initializeInspectorLiveReports(){
    try{
      const reports=await loadInspectorLiveReports();
      renderInspectorLiveReport(reports[0]||null);
      if(reports.length>1){
        const host=$("wbLiveReportContent");
        if(host){
          const details=node("details","wb-live-report-history");
          details.append(node("summary","","Sesiones anteriores del Inspector ("+(reports.length-1)+")"));
          const list=node("div","wb-live-report-history-list");
          for(const report of reports.slice(1,21)){
            const row=node("div","wb-live-report-history-row");
            row.append(node("strong","",niceDate(report.finishedAt||report.generatedAt)));
            row.append(node("span","",(report.gameBuild||"Build desconocido")+" · "+String(report.sampleCount??report.samples?.length??0)+" muestras"));
            const open=node("button","wb-button","Ver informe");open.type="button";open.addEventListener("click",()=>renderInspectorLiveReport(report));
            row.append(open);list.append(row);
          }
          details.append(list);host.append(details);
        }
      }
    }catch(error){const state=$("wbLiveReportState");if(state)state.textContent="No se pudo abrir el archivo de informes del Inspector: "+String(error.message||error);}
  }
  function exportInspectorLiveReport(){
    if(!latestInspectorLiveReport)return;
    const blob=new Blob([JSON.stringify(latestInspectorLiveReport,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),link=document.createElement("a");
    link.href=url;link.download="el-sin-nombre-informe-inspector-"+String(latestInspectorLiveReport.sessionId||Date.now()).replace(/[^a-z0-9_-]/gi,"-")+".json";
    document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function receiveInspectorLiveReport(event){
    const report=event.detail;
    if(!report||!report.sessionId||!Array.isArray(report.samples))return;
    renderInspectorLiveReport(report);
    try{await saveInspectorLiveReport(report);await initializeInspectorLiveReports();const state=$("wbLiveReportState");if(state)state.textContent+=" · Guardado correctamente.";}
    catch(error){const state=$("wbLiveReportState");if(state)state.textContent="El informe está visible, pero no se pudo guardar: "+String(error.message||error);}
    const panel=$("wbTabInforme"),button=$("wbTabButtonInforme");
    if(panel&&button){button.dataset.hasNewReport="true";button.setAttribute("aria-label","Informe de la sesión disponible");}
  }

  function init() {
    const main=$("inicio");
    if(!main || $("inspector-workbench"))return;
    document.body.classList.add("wb-inspector-immersive");
    buildWorkbench(main);
    let savedMode = "guided";
    try { savedMode = sessionStorage.getItem("elsn-inspector-ui-mode") || "guided"; } catch (_) {}
    setUiMode(savedMode === "expert" ? "expert" : "guided");
    bindReportActions();
    loadReport();
    initializeInspectorLiveReports();
    $("wbLiveReportExport")?.addEventListener("click",exportInspectorLiveReport);
    window.addEventListener("elsn-inspector-session-report",receiveInspectorLiveReport);
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){loadReport();initializeInspectorLiveReports();}});
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();