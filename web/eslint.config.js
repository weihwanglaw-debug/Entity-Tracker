import js from '@eslint/js'
import ts from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['src/api/generated/**'] },
  js.configs.recommended, ...ts.configs.recommended,
  { plugins: { 'react-hooks': hooks }, rules: {
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'error',
    'no-restricted-syntax': ['error',
      "JSXAttribute[name.name='style']",
      "JSXOpeningElement[name.name=/^(div|span)$/] > JSXAttribute[name.name='onClick']",
    ],
  } },
]
