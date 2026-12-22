/* ==========================================================================
   HUB DDPM & GTE — Gráficos SVG Nativos & Listas de Ranking (100% Offline)
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = (global.HubDDPM = global.HubDDPM || {});
  const { escapeHtml, formatNumber, formatMonthLabel } = Hub.utils;
  const { AUDIENCE_KEYS, AUDIENCE_META } = Hub.constants;

  function renderAxisComparison(container, metrics, onSelectAxis) {
    if (!container) return;
    const ddpm = metrics.byAxis.ddpm_pedagogica;
    const gte = metrics.byAxis.gte_te;
    const totalPart = ddpm.participantes + gte.participantes;
    const pctDdpm = totalPart > 0 ? Math.round((ddpm.participantes / totalPart) * 100) : 50;
    const pctGte = totalPart > 0 ? 100 - pctDdpm : 50;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2>Comparativo DDPM Pedagógica vs. GTE (Tecnologia Educacional)</h2>
          <p>A DDPM reúne a GFC e equipes pedagógicas junto à GTE. Clique em um bloco para abrir o painel específico.</p>
        </div>
        <span class="badge badge-hub">Visão Consolidada</span>
      </div>
      <div class="axis-split-grid">
        <button type="button" class="axis-box axis-ddpm" data-jump-view="ddpm_pedagogica">
          <div class="axis-box-head">
            <span><span class="nav-dot dot-ddpm" style="display:inline-block;margin-right:6px;"></span>DDPM • Formação Pedagógica (GFC e Equipes)</span>
            <span class="badge badge-ddpm">${totalPart > 0 ? `${pctDdpm}%` : '—'}</span>
          </div>
          <div class="axis-box-stats">
            <span class="axis-big">${formatNumber(ddpm.participantes)} <small class="axis-sub">participantes</small></span>
            <span class="axis-sub">${formatNumber(ddpm.formacoes)} formações • ${formatNumber(ddpm.horas)} h</span>
          </div>
        </button>

        <button type="button" class="axis-box axis-gte" data-jump-view="gte_te">
          <div class="axis-box-head">
            <span><span class="nav-dot dot-gte" style="display:inline-block;margin-right:6px;"></span>GTE • Tecnologia Educacional (TE)</span>
            <span class="badge badge-gte">${totalPart > 0 ? `${pctGte}%` : '—'}</span>
          </div>
          <div class="axis-box-stats">
            <span class="axis-big">${formatNumber(gte.participantes)} <small class="axis-sub">participantes</small></span>
            <span class="axis-sub">${formatNumber(gte.formacoes)} formações • ${formatNumber(gte.horas)} h</span>
          </div>
        </button>
      </div>
      <div>
        <div class="proportion-track" role="img" aria-label="Proporção de participantes entre DDPM Pedagógica (${pctDdpm}%) e GTE (${pctGte}%)">
          <div class="seg-ddpm" style="width:${totalPart > 0 ? pctDdpm : 0}%"></div>
          <div class="seg-gte" style="width:${totalPart > 0 ? pctGte : 0}%"></div>
        </div>
        <div class="proportion-legend" style="margin-top:0.35rem;">
          <span>DDPM Pedagógica: <strong>${formatNumber(ddpm.participantes)}</strong> (${totalPart > 0 ? `${pctDdpm}%` : '0%'})</span>
          <span>GTE (TE): <strong>${formatNumber(gte.participantes)}</strong> (${totalPart > 0 ? `${pctGte}%` : '0%'})</span>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-jump-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof onSelectAxis === 'function') {
          onSelectAxis(btn.getAttribute('data-jump-view'));
        }
      });
    });
  }

  function renderMonthlyChart(container, monthlyData, activeView) {
    if (!container) return;
    if (!monthlyData || monthlyData.length === 0) {
      container.innerHTML = `<div class="empty-state">Nenhum dado mensal disponível para os filtros atuais.</div>`;
      return;
    }

    const width = Math.max(460, monthlyData.length * 98);
    const height = 248;
    const pad = { top: 28, right: 20, bottom: 42, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const getBarTotal = (d) => {
      if (activeView === 'ddpm_pedagogica') return d.ddpm_pedagogica;
      if (activeView === 'gte_te') return d.gte_te;
      return d.total;
    };

    const rawMax = Math.max(...monthlyData.map(getBarTotal), 1);
    const maxVal = Math.ceil(rawMax / 20) * 20;
    const ticks = 4;

    let gridSvg = '';
    for (let i = 0; i <= ticks; i += 1) {
      const value = Math.round((maxVal / ticks) * i);
      const y = pad.top + plotH - (plotH * i) / ticks;
      gridSvg += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" class="${i === 0 ? 'chart-axis-line' : 'chart-grid-line'}" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" class="chart-bar-label">${formatNumber(value)}</text>
      `;
    }

    const groupW = plotW / monthlyData.length;
    const barsSvg = monthlyData.map((d, idx) => {
      const cx = pad.left + groupW * idx + groupW / 2;
      const monthLabel = escapeHtml(formatMonthLabel(d.mes, false));

      if (activeView === 'consolidado') {
        const bw = Math.min(24, groupW * 0.30);
        const gap = 4;
        const hDdpm = (d.ddpm_pedagogica / maxVal) * plotH;
        const hGte = (d.gte_te / maxVal) * plotH;
        const yDdpm = pad.top + plotH - hDdpm;
        const yGte = pad.top + plotH - hGte;

        return `
          <g>
            <title>${monthLabel} — DDPM Pedagógica: ${formatNumber(d.ddpm_pedagogica)} (${d.formacoes_ddpm} form.) | GTE: ${formatNumber(d.gte_te)} (${d.formacoes_gte} form.)</title>
            <rect x="${cx - bw - gap / 2}" y="${yDdpm}" width="${bw}" height="${Math.max(hDdpm, 0)}" rx="5" fill="var(--ddpm-500)" />
            ${d.ddpm_pedagogica > 0 ? `<text x="${cx - bw / 2 - gap / 2}" y="${yDdpm - 6}" text-anchor="middle" class="chart-value-label">${formatNumber(d.ddpm_pedagogica)}</text>` : ''}
            <rect x="${cx + gap / 2}" y="${yGte}" width="${bw}" height="${Math.max(hGte, 0)}" rx="5" fill="var(--gte-500)" />
            ${d.gte_te > 0 ? `<text x="${cx + bw / 2 + gap / 2}" y="${yGte - 6}" text-anchor="middle" class="chart-value-label">${formatNumber(d.gte_te)}</text>` : ''}
            <text x="${cx}" y="${height - 16}" text-anchor="middle" class="chart-bar-label">${monthLabel}</text>
            <text x="${cx}" y="${height - 3}" text-anchor="middle" class="chart-bar-label" style="font-size:9.5px;opacity:0.75;">${d.formacoes} form.</text>
          </g>
        `;
      }

      const val = getBarTotal(d);
      const formCount = activeView === 'gte_te' ? d.formacoes_gte : d.formacoes_ddpm;
      const bw = Math.min(44, groupW * 0.48);
      const bh = (val / maxVal) * plotH;
      const by = pad.top + plotH - bh;
      const color = activeView === 'gte_te' ? 'var(--gte-500)' : 'var(--ddpm-500)';

      return `
        <g>
          <title>${monthLabel} — ${formatNumber(val)} participantes em ${formCount} formação(ões)</title>
          <rect x="${cx - bw / 2}" y="${by}" width="${bw}" height="${Math.max(bh, 0)}" rx="6" fill="${color}" />
          ${val > 0 ? `<text x="${cx}" y="${by - 6}" text-anchor="middle" class="chart-value-label">${formatNumber(val)}</text>` : ''}
          <text x="${cx}" y="${height - 16}" text-anchor="middle" class="chart-bar-label">${monthLabel}</text>
          <text x="${cx}" y="${height - 3}" text-anchor="middle" class="chart-bar-label" style="font-size:9.5px;opacity:0.75;">${formCount} form.</text>
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <div class="monthly-chart-wrap">
        <svg class="monthly-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolução mensal de participantes em formações">
          ${gridSvg}
          ${barsSvg}
        </svg>
      </div>
    `;
  }

  function renderAudienceChart(container, publicoTotals) {
    if (!container) return;
    const total = AUDIENCE_KEYS.reduce((acc, k) => acc + (Number(publicoTotals[k]) || 0), 0);
    if (total === 0) {
      container.innerHTML = `<div class="empty-state">Sem participantes registrados para este filtro.</div>`;
      return;
    }

    const sorted = AUDIENCE_KEYS
      .map((key, idx) => ({
        key,
        label: AUDIENCE_META[key].label,
        value: Number(publicoTotals[key]) || 0,
        colorIdx: (idx % 6) + 1
      }))
      .sort((a, b) => b.value - a.value);

    const maxVal = Math.max(...sorted.map((item) => item.value), 1);

    container.innerHTML = `
      <div class="bar-list">
        ${sorted.map((item) => {
          const pct = Math.round((item.value / total) * 100);
          const barW = Math.round((item.value / maxVal) * 100);
          return `
            <div class="bar-row">
              <div class="bar-row-meta">
                <span class="bar-name">${escapeHtml(item.label)}</span>
                <span class="bar-num">${formatNumber(item.value)} (${pct}%)</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill fill-${item.colorIdx}" style="width:${item.value > 0 ? Math.max(barW, 3) : 0}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderRankingList(container, items, options) {
    if (!container) return;
    const limit = (options && options.limit) || 7;
    const list = (items || []).slice(0, limit);

    if (list.length === 0) {
      container.innerHTML = `<div class="empty-state">Sem registros para exibir no ranking.</div>`;
      return;
    }

    const maxVal = Math.max(...list.map((i) => i.participantes), 1);

    container.innerHTML = `
      <div class="bar-list">
        ${list.map((item) => {
          const width = Math.round((item.participantes / maxVal) * 100);
          const onlyGte = item.eixos && item.eixos.length === 1 && item.eixos[0] === 'gte_te';
          const onlyDdpm = item.eixos && item.eixos.length === 1 && item.eixos[0] === 'ddpm_pedagogica';
          const fillClass = onlyGte ? 'fill-gte' : (onlyDdpm ? 'fill-ddpm' : '');
          const eixoBadge = onlyGte
            ? '<span class="badge badge-gte" style="padding:0.08rem 0.4rem;font-size:0.65rem;">GTE</span>'
            : (onlyDdpm
              ? '<span class="badge badge-ddpm" style="padding:0.08rem 0.4rem;font-size:0.65rem;">DDPM</span>'
              : '<span class="badge badge-hub" style="padding:0.08rem 0.4rem;font-size:0.65rem;">Misto</span>');

          return `
            <div class="bar-row">
              <div class="bar-row-meta">
                <span class="bar-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)} ${eixoBadge}</span>
                <span class="bar-num">${formatNumber(item.participantes)} part. • ${formatNumber(item.formacoes)} form.</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill ${fillClass}" style="width:${Math.max(width, 4)}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  Hub.charts = {
    renderAxisComparison,
    renderMonthlyChart,
    renderAudienceChart,
    renderRankingList
  };
})(typeof window !== 'undefined' ? window : globalThis);
