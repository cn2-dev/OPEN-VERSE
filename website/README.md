# OPEN-VERSE Website

The OPEN-VERSE website is the official documentation and showcase website for the OPEN-VERSE platform. It provides comprehensive documentation, tutorials, and resources for users and developers.

## Website Overview

The OPEN-VERSE website serves as the central hub for all things OPEN-VERSE. It includes:

- Comprehensive documentation for the OPEN-VERSE platform
- Tutorials and getting started guides
- API references and tool documentation
- Showcase of skills and use cases
- Community resources and links

## Technology Stack

The website is built with modern web technologies:

- **Framework**: React with Vite
- **Styling**: CSS Modules and Tailwind CSS
- **State Management**: React Context and Zustand
- **Routing**: React Router
- **TypeScript**: For type safety and better development experience
- **Testing**: Jest and React Testing Library
- **CI/CD**: GitHub Actions for automated testing and deployment
- **Hosting**: Vercel (with automatic deployments from GitHub)

## Getting Started

### Prerequisites

- Node.js (v18.x or higher)
- npm (comes with Node.js)
- Git (for version control)

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/cn2-dev/OPEN-VERSE.git
   cd OPEN-VERSE
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

### Development

To develop the website locally:

```bash
npm run dev
```

This will start the development server with hot reload on port 3000.

### Building for Production

To build the website for production:

```bash
npm run build
```

This will create a `dist/` directory with the optimized production build.

### Preview

To preview the production build:

```bash
npm run preview
```

## Deployment

The website is deployed to Vercel. To deploy your changes:

```bash
npm run deploy
```

Or use the Vercel CLI:

```bash
npm install -g vercel
vercel
```

## Website Features

- Responsive design for all devices
- Dark mode support
- Multi-language support (via i18n)
- Accessibility features (WCAG 2.1 compliant)
- Performance optimized with code splitting and lazy loading
- SEO-friendly structure with proper metadata and sitemaps
- Interactive documentation with code examples
- Search functionality
- User authentication and account management

## Documentation

For detailed documentation about the website's architecture, development process, and feature implementation, see the [website documentation](website/docs/).

## Releases

Public installers, checksums and release notes are published at [cn2-dev/open-verse-releases](https://github.com/cn2-dev/open-verse-releases). The website source is proprietary and maintained internally by CN2.

## License

Proprietary. All rights reserved by CN2. The public release channel distributes compiled binaries only.