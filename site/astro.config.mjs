// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://mcp-tool-shop-org.github.io',
  base: '/claude-synergy',
  integrations: [
    starlight({
      title: 'Claude Synergy',
      description: 'Local mirror of Anthropic product changelogs with hybrid search and MCP server.',
      disable404Route: true,
      logo: {
        src: './src/assets/logo.png',
        alt: '',
        href: '/claude-synergy/',
        replacesTitle: false,
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/mcp-tool-shop-org/claude-synergy' },
      ],
      sidebar: [
        {
          label: 'Handbook',
          items: [{ autogenerate: { directory: 'handbook' } }],
        },
      ],
      customCss: ['./src/styles/starlight-custom.css'],
      components: {
        Search: './src/components/Search.astro',
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
