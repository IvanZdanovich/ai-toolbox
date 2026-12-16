// Accessibility trees in the shape Accessibility.getFullAXTree returns them.

const node = (nodeId, role, extra = {}) => ({
  nodeId: String(nodeId),
  role: { type: 'role', value: role },
  ignored: false,
  childIds: [],
  ...extra,
});

const named = (value) => ({ type: 'computedString', value });
const prop = (name, value) => ({ name, value: { type: 'boolean', value } });

/** A sign-in page: text, a heading, a link, two fields and a checkbox. */
export const signInPage = [
  node(1, 'RootWebArea', {
    name: named('Sign in'),
    childIds: ['2', '3', '4', '5', '6', '7', '9', '10'],
  }),
  node(2, 'heading', {
    parentId: '1',
    name: named('Sign in'),
    properties: [{ name: 'level', value: { type: 'integer', value: 1 } }],
    childIds: ['11'],
  }),
  node(3, 'StaticText', { parentId: '1', name: named('Welcome back') }),
  node(4, 'link', {
    parentId: '1',
    name: named('Forgot password?'),
    backendDOMNodeId: 40,
    properties: [
      { name: 'url', value: { type: 'string', value: 'https://a.test/reset' } },
    ],
    childIds: ['12'],
  }),
  node(5, 'textbox', {
    parentId: '1',
    name: named('Email'),
    value: { type: 'string', value: 'ada@a.test' },
    backendDOMNodeId: 50,
    properties: [prop('required', true)],
  }),
  node(6, 'textbox', {
    parentId: '1',
    name: named('Password'),
    value: { type: 'string', value: '••••••' },
    backendDOMNodeId: 60,
  }),
  node(7, 'button', {
    parentId: '1',
    name: named('Sign in'),
    backendDOMNodeId: 70,
    childIds: ['8'],
  }),
  node(8, 'StaticText', { parentId: '7', name: named('Sign in') }),
  node(9, 'checkbox', {
    parentId: '1',
    name: named('Remember me'),
    backendDOMNodeId: 90,
    properties: [prop('checked', 'true')],
  }),
  node(10, 'generic', {
    parentId: '1',
    ignored: true,
    childIds: ['13'],
  }),
  node(11, 'StaticText', { parentId: '2', name: named('Sign in') }),
  node(12, 'StaticText', { parentId: '4', name: named('Forgot password?') }),
  node(13, 'StaticText', { parentId: '10', name: named('Footer text') }),
];

/** The outline signInPage reads as, line by line. */
export const signInOutline = [
  '# Sign in',
  'Welcome back',
  '[1] link "Forgot password?" → https://a.test/reset',
  '[2] textbox "Email" value="ada@a.test" required',
  '[3] textbox "Password"',
  '[4] button "Sign in"',
  '[5] checkbox "Remember me" checked',
  'Footer text',
];

/** A page `depth` containers deep, with one line of text at the bottom. */
export function deepPage(depth) {
  const nodes = Array.from({ length: depth }, (_, i) =>
    node(i + 1, 'generic', {
      parentId: i === 0 ? undefined : String(i),
      childIds: [String(i + 2)],
    })
  );
  nodes.push(
    node(depth + 1, 'StaticText', {
      parentId: String(depth),
      name: named('At the bottom'),
    })
  );
  return nodes;
}

/** A page of `count` buttons. */
export function pageOfButtons(count) {
  const ids = Array.from({ length: count }, (_, i) => String(i + 2));
  return [
    node(1, 'RootWebArea', { childIds: ids }),
    ...ids.map((id) =>
      node(id, 'button', {
        parentId: '1',
        name: named(`Button ${id}`),
        backendDOMNodeId: Number(id),
      })
    ),
  ];
}

/** A field whose <label> text the tree reads just before the field. */
export const labelledField = [
  node(1, 'RootWebArea', { childIds: ['2', '3'] }),
  node(2, 'StaticText', { parentId: '1', name: named('Email') }),
  node(3, 'textbox', {
    parentId: '1',
    name: named('Email'),
    backendDOMNodeId: 30,
  }),
];

/** A contact form: a field, a native drop-down, and a send button, inside a
 * form, with a link outside it. */
export const contactForm = [
  node(1, 'RootWebArea', { name: named('Contact'), childIds: ['2', '9'] }),
  node(2, 'form', { parentId: '1', childIds: ['3', '4', '8'] }),
  node(3, 'textbox', {
    parentId: '2',
    name: named('Name'),
    backendDOMNodeId: 30,
  }),
  node(4, 'combobox', {
    parentId: '2',
    name: named('Country'),
    value: { type: 'string', value: 'Austria' },
    backendDOMNodeId: 40,
    childIds: ['5'],
  }),
  node(5, 'MenuListPopup', { parentId: '4', childIds: ['11'] }),
  // Chrome wraps the options in an ignored node, as it does here.
  node(11, 'none', {
    parentId: '5',
    ignored: true,
    childIds: ['6', '7', '10'],
  }),
  node(6, 'option', { parentId: '11', name: named('Austria') }),
  node(7, 'option', { parentId: '11', name: named('Germany') }),
  node(10, 'option', { parentId: '11', name: named('Greece') }),
  node(8, 'button', {
    parentId: '2',
    name: named('Send message'),
    backendDOMNodeId: 80,
  }),
  node(9, 'link', {
    parentId: '1',
    name: named('Help'),
    backendDOMNodeId: 90,
    properties: [
      { name: 'url', value: { type: 'string', value: 'https://a.test/help' } },
    ],
  }),
];
