/* Site configuration. One switch picks the data folder.
   Default reads the real files in data/. Add ?sample=1 to any page to read the fake fixtures in data-sample/. */
(function () {
  var params = new URLSearchParams(location.search);
  var SAMPLE = params.get('sample') === '1';

  window.ENC_CONFIG = {
    DATA_DIR: SAMPLE ? 'data-sample' : 'data',
    SAMPLE: SAMPLE,
    // The research was finished on this day. Anything added or dated after it is marked "New".
    RESEARCHED: '2026-12-28',
    // ?on=2027-01-12 shows the site as it will read on that day. For checking only.
    ON: /^\d{4}-\d{2}-\d{2}$/.test(params.get('on') || '') ? params.get('on') : '',
    // The three chosen accounts, in the order used when companies.json gives no "pick" status.
    PICKS: SAMPLE ? ['sample-robotics', 'example-meddevices', 'demo-video-labs'] : ['skild-ai', 'jnj-medtech', 'norfolk-southern'],
    // Rubric weights from the grading lens (section e). They add to 100.
    CRITERIA: [
      { key: 'data_match', label: 'Data match', short: 'Data', max: 25, weight: 25 },
      { key: 'why_now', label: 'Why now', short: 'Now', max: 20, weight: 20 },
      { key: 'proof', label: 'Proof Encord can show', short: 'Proof', max: 15, weight: 15 },
      { key: 'deal_size', label: 'Deal size and expansion', short: 'Deal', max: 15, weight: 15 },
      { key: 'reach', label: 'East Coast proximity', short: 'Proximity', max: 15, weight: 15 },
      { key: 'brand', label: 'Brand and vertical value', short: 'Brand', max: 10, weight: 10 }
    ],
    PRESETS: [
      { id: 'timing', label: 'Timing first', weights: { data_match: 20, why_now: 35, proof: 10, deal_size: 10, reach: 15, brand: 10 } },
      { id: 'reach', label: 'East Coast proximity first', weights: { data_match: 20, why_now: 15, proof: 15, deal_size: 10, reach: 30, brand: 10 } },
      { id: 'brand', label: 'Brand first', weights: { data_match: 20, why_now: 15, proof: 15, deal_size: 15, reach: 10, brand: 25 } }
    ]
  };
})();
