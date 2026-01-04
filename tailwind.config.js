/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'editor-bg': '#1e1e1e',
        'sidebar-bg': '#252526',
        'activity-bar-bg': '#333333',
        'status-bar-bg': '#007acc',
        'border-color': '#454545',
        'text-primary': '#cccccc',
      }
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
}

