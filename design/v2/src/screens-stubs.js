/* Stub screens for navigation entries whose real screens arrive in parts 2 to 4.
   A later part replaces a stub by calling registerScreen with the same id. */
function stubScreen(title, sub, slotName, note) {
  return pageHead(title, sub) + slot(slotName, note);
}
registerScreen({ id: 'ai-home', route: '/o/:org/ai', title: 'AI home', nav: 'ai', states: ['default'], roles: ['org_admin', 'qa_lead', 'qa_engineer', 'developer'],
  render: () => stubScreen('AI home', 'Your starting point for every AI feature.', 'screen:ai-home', 'The AI front door (ask, suggestions, recent AI work) arrives in part 2.') });
registerScreen({ id: 'test-plans', route: '/o/:org/test-plans', title: 'Test plans', nav: 'plans', states: ['default'],
  render: () => stubScreen('Test plans', 'Plan what to test for a release or a feature.', 'screen:test-plans', 'Test plans arrive in part 4.') });
registerScreen({ id: 'exploratory', route: '/o/:org/exploratory', title: 'Exploratory sessions', nav: 'explore', states: ['default'],
  render: () => stubScreen('Exploratory sessions', 'Timed sessions with notes, findings and bugs.', 'screen:exploratory', 'Exploratory sessions arrive in part 4.') });
registerScreen({ id: 'guide', route: '/o/:org/guide', title: 'Guide', nav: 'guide', states: ['default'],
  render: () => stubScreen('Guide', 'How QA Pilot works, with short walkthroughs.', 'screen:guide', 'The guide arrives in part 3.') });
