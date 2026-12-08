# AI Use Disclosure

## Overview

The team used GPT-6.2 Sol with Codex for EventNest planning, implementation, documentation, debugging and testing. ChatGPT assisted report preparation. Codex assisted technical figure production and LaTeX integration.

The team used an AI-assisted development workflow in which project requirements, application architecture, design decisions and acceptance criteria were established and refined by the team, while Codex assisted with code generation, implementation, troubleshooting and technical documentation. The team actively reviewed and iterated on the application throughout development rather than treating AI-generated outputs as final deliverables.

The project follows the AI-assisted coding route and does not claim the hand-coding bonus.

## Breakdown of AI Assistance and Team Contributions

| Area | AI Assistance | Team Contributions |
| --- | --- | --- |
| Project planning and architecture | Assisted with implementation planning, technical recommendations, project structure and documentation, including `README.md`, the API contract and design documents. | Defined the application concept, target users, functional requirements, development priorities, system architecture and scope of the final deliverables. Reviewed and refined technical proposals throughout development. |
| Application foundation and backend | Assisted with implementing the Express server, static file serving, API routes, middleware and application configuration. | Established the overall application structure, evaluated implementation approaches, refined backend requirements and coordinated frontend–backend integration. |
| Database design and management | Assisted with SQLite schema implementation, migrations, database queries, seed scripts and persistence-related changes. | Designed and refined the data model, entity relationships, CRUD requirements and data integrity rules. Reviewed and adjusted the database structure as application requirements evolved. |
| Frontend and UI/UX design | Assisted with implementing HTML, CSS and JavaScript components, interactive controls, responsive layouts and frontend functionality. | Established the visual identity, colour palette, page layouts and interaction flows. Reviewed and iteratively refined visual consistency, readability, navigation, information presentation and responsive behaviour. |
| Authentication and user profiles | Assisted with implementing registration, sign-in, logout, persistent sessions, origin validation, profile editing and account deletion. | Defined account management requirements, user journeys, access control rules and expected security behaviour. Reviewed the implemented functionality against these requirements. |
| Events, announcements and bookmarks | Assisted with implementing frontend forms, backend handlers and CRUD operations for events, announcements, bookmarks and personal notes. | Designed the functional requirements, entity ownership rules, user interaction flows and privacy expectations. Refined features based on practical usage and testing. |
| Event covers and visual assets | Assisted with image upload, normalization, cleanup, cover viewing functionality, favicon implementation and related configuration. | Defined image management requirements, reviewed cover presentation and usability, and refined the visual experience across different pages and screen sizes. |
| Demonstration dataset | Assisted with generating fictional sample data, implementing seed scripts and updating database records. | Curated, reviewed and revised the demonstration dataset, including event titles, descriptions, locations and organiser information, to create a diverse and realistic campus event experience. |
| Deployment and configuration | Assisted with Railway configuration, troubleshooting, deployment-related documentation and persistence checks. | Managed the GitHub repository and Railway deployment, configured the production environment and persistent storage, and coordinated application updates and deployment decisions. |
| Testing and quality assurance | Assisted with generating automated tests under `tests/`, executing test suites, conducting browser-based checks and documenting test results. | Established acceptance criteria, performed manual functional and visual testing, reviewed application behaviour, identified issues and coordinated subsequent improvements. |
| Documentation and final deliverables | Assisted with drafting, revising and formatting technical documentation and supporting project materials. | Reviewed the accuracy and completeness of documentation, organised project evidence, and took responsibility for the content and presentation of the final submission. |

## Testing and Verification

The application was evaluated through a combination of automated testing, AI-assisted browser testing and manual testing by the team.

Verification activities included:

- Clean installation, database initialization, seeding and application startup.
- Automated testing of API functionality, CRUD operations, authentication, authorization, data integrity and image handling.
- Manual review of core user journeys, application functionality and interface presentation.
- Desktop and mobile browser checks covering usability, responsive layouts and interactive components.
- Railway deployment checks covering production behaviour and database persistence.
- Review and refinement of the demonstration dataset and its presentation within the deployed application.

A recorded clean local test run passed 25 of 25 automated tests. Detailed test outcomes, coverage, testing methods and any outstanding limitations are documented in the project testing records.

AI-assisted checks and manual team verification are distinguished where applicable. AI-assisted acceptance checks are not presented as independently performed human tests.

## Team Responsibility

Although AI was used extensively to support implementation and development efficiency, the team remained responsible for the project's requirements, design decisions, technical direction, iterative refinement, testing and final deliverables.

All submitted application and report content is manually reviewed by the team. The team takes responsibility for understanding, maintaining and presenting the submitted work.

## Supporting Records

- [Testing summary](docs/final-testing-summary.md)
- [Browser test cases](docs/test-results.md)
