// The one axe run of the accessibility gate (WCAG 2.0 and 2.1, A and AA), shared by scripts/check-app-axe.mjs and the fixture runner
// (e2e/scripts/check-fixture.mjs) the negative tests use, so a fixture with a known violation proves the real rule set catches it.
import AxeBuilder from '@axe-core/playwright';

export async function axeViolations(page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze();
  return result.violations;
}
