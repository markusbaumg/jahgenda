<script>
  /* The venue sheet (PLAN §5.5, story S10) on the one sheet (Sheet.svelte): a map pin's venue – or the
   * venues of one house, which share a pin – with its upcoming rows under the filters, in the list's
   * anatomy (DayGroup: day strips, one button per show). A row opens the show sheet on top of this one;
   * Back or ✕ there comes back here, Back or ✕ here back to the map with the focus on the pin
   * (src/stores/views.svelte.js openVenue). There is no jump to the list. */
  import Sheet from "./Sheet.svelte";
  import DayGroup from "../DayGroup.svelte";
  import { views } from "../../stores/views.svelte.js";
  import { nShows } from "../../stores/filters.svelte.js";

  const v = $derived(views.venue);
</script>

{#snippet kicker()}
  {#if v}
    <p class="venue-where">
      {v.city}
      <img class="crest" src="img/cantons/{v.canton}.svg" alt="" width="13" height="16" />
      <span aria-hidden="true">·</span>
      {nShows(v.items.length)}
    </p>
  {/if}
{/snippet}

<Sheet
  open={views.venueOpen}
  title={v ? v.title : ""}
  name="venue"
  onclose={() => views.closeVenue()}
  opener={() => views.venueOpener}
  {kicker}
>
  {#if v}
    <div class="venue-rows shows"><DayGroup items={v.items} /></div>
  {/if}
</Sheet>
