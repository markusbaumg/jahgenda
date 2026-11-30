<script>
  /* Genres: the allowed slugs of data/genres.json in filter order, with label, style family and what each one
   * covers; below them the event types of data/types.json (the optional show field `type`). */
  let { files } = $props();
  const list = (doc, key) =>
    (doc && Array.isArray(doc[key]) ? doc[key] : []).filter((x) => x && typeof x === "object");
  const genres = list(files.genres, "genres");
  const types = list(files.types, "types");
  // A family is a genre whose own family is itself: show its label («Reggae»), the slug if it has none.
  const familyLabel = (slug) => genres.find((g) => g.slug === slug)?.label || slug;
</script>

<h2 class="section-title">Genres <small>(data/genres.json)</small></h2>
<p class="mp-muted">
  Die erlaubten Genres, in der Reihenfolge der Filter auf der Agenda. Die Familie fasst sie zu Stilen zusammen
  (<code>festival</code> ist ein Format und gehört zu keiner).
</p>
{#if !files.genres}
  <p class="bad" role="status">data/genres.json konnte nicht geladen werden.</p>
{:else}
  <!-- A table without links: the box itself takes the focus, so it scrolls sideways from the keyboard too
       (axe scrollable-region-focusable). -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrollable region must be focusable, WCAG 2.1.1) -->
  <div class="mp-tbl" tabindex="0" role="region" aria-label="Genres">
    <table>
      <thead><tr><th>Slug</th><th>Label</th><th>Familie</th><th>Deckt ab</th></tr></thead>
      <tbody>
        {#each genres as g (g.slug)}
          <tr>
            <td><code>{g.slug}</code></td>
            <td>{g.label}</td>
            <td>{g.family ? familyLabel(g.family) : "–"}</td>
            <td class="hint">{g.maps}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
<p class="mp-edit">
  <a href="https://github.com/markusbaumg/jahgenda/edit/main/data/genres.json" target="_blank" rel="noopener"
    >genres.json auf GitHub bearbeiten</a
  >
</p>

<h2 class="section-title">Event-Typen <small>(data/types.json)</small></h2>
<p class="mp-muted">
  Die erlaubten Werte des optionalen Felds <code>type</code> einer Show. Der Scraper setzt es nur, wenn die
  Event-Seite es klar sagt; eine Show mit <code>end_date</code> kann nur <code>festival</code> sein.
</p>
{#if !files.types}
  <p class="bad" role="status">data/types.json konnte nicht geladen werden.</p>
{:else}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrollable region must be focusable, WCAG 2.1.1) -->
  <div class="mp-tbl" tabindex="0" role="region" aria-label="Event-Typen">
    <table>
      <thead><tr><th>Slug</th><th>Label</th><th>Deckt ab</th></tr></thead>
      <tbody>
        {#each types as t (t.slug)}
          <tr><td><code>{t.slug}</code></td><td>{t.label}</td><td class="hint">{t.maps}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
<p class="mp-edit">
  <a href="https://github.com/markusbaumg/jahgenda/edit/main/data/types.json" target="_blank" rel="noopener"
    >types.json auf GitHub bearbeiten</a
  >
</p>
