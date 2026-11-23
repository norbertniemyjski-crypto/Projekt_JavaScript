// Dokumentacja API w formacie OpenAPI 3 (wyświetlana przez Swagger UI pod /api-docs)
const { SPORTS, LEVELS, AREA, MIN_PLAYERS, MAX_PLAYERS } = require('./utils/eventUtils');

// Gotowe odpowiedzi błędów używane w wielu endpointach
const errorResponse = (description, example) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Message' }, example } }
});

const validationResponse = (example) => ({
  description: 'Błąd walidacji danych',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/ValidationError' }, example } }
});

const unauthorized = errorResponse('Brak tokena lub token nieprawidłowy', { message: 'Brak tokena, dostęp odmówiony.' });
const notFound = errorResponse('Wydarzenie nie istnieje', { message: 'Nie znaleziono wydarzenia o podanym ID.' });
const serverError = errorResponse('Błąd serwera', { message: 'Wewnętrzny błąd serwera.' });

const eventIdParam = {
  name: 'id',
  in: 'path',
  required: true,
  description: 'Id wydarzenia (dodatnia liczba całkowita)',
  schema: { type: 'integer', minimum: 1 }
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'ZagrajmyBIA API',
    version: '1.0.0',
    description:
      'REST API serwisu do organizacji gier i wydarzeń sportowych w Białymstoku.\n\n' +
      'Aby wywołać endpointy wymagające logowania: zarejestruj konto, zaloguj się przez `POST /api/auth/login`, ' +
      'skopiuj `token` i wklej go w oknie **Authorize** (bez słowa Bearer).\n\n' +
      'Status wydarzenia jest liczony automatycznie: **Planowane**, **Brak miejsc** (zapisanych = limit), ' +
      '**Zakończone** (termin minął).'
  },
  servers: [{ url: 'http://localhost:3000', description: 'Serwer lokalny' }],
  tags: [
    { name: 'Autoryzacja', description: 'Rejestracja, logowanie i profil' },
    { name: 'Wydarzenia', description: 'Zarządzanie ogłoszeniami' },
    { name: 'Udział w wydarzeniach', description: 'Zapisy i rezygnacje' }
  ],

  paths: {
    '/api/auth/register': {
      post: {
        tags: ['Autoryzacja'],
        summary: 'Rejestracja nowego konta',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterInput' } } }
        },
        responses: {
          201: {
            description: 'Konto utworzone',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: { type: 'string', example: 'Konto zostało pomyślnie utworzone.' },
                    user: { $ref: '#/components/schemas/UserShort' }
                  }
                }
              }
            }
          },
          400: validationResponse({
            message: 'Błąd walidacji',
            errors: ['Podaj poprawny adres e-mail.', 'Hasło musi mieć od 8 do 72 znaków.']
          }),
          409: errorResponse('E-mail jest już zajęty', { message: 'Użytkownik o podanym adresie e-mail już istnieje.' }),
          500: serverError
        }
      }
    },

    '/api/auth/login': {
      post: {
        tags: ['Autoryzacja'],
        summary: 'Logowanie i wygenerowanie tokena JWT',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginInput' } } }
        },
        responses: {
          200: {
            description: 'Zalogowano',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginResponse' } } }
          },
          400: validationResponse({ message: 'Błąd walidacji', errors: ['Podaj e-mail i hasło.'] }),
          401: errorResponse('Zły e-mail lub hasło', { message: 'Nieprawidłowy e-mail lub hasło.' }),
          500: serverError
        }
      }
    },

    '/api/auth/me': {
      get: {
        tags: ['Autoryzacja'],
        summary: 'Dane zalogowanego użytkownika (profil)',
        description: 'Zwraca dane użytkownika oraz listy meczów zorganizowanych i tych, do których dołączył (kalendarz w profilu).',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Dane użytkownika',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Me' } } }
          },
          401: unauthorized,
          500: serverError
        }
      }
    },

    '/api/events': {
      get: {
        tags: ['Wydarzenia'],
        summary: 'Pobranie listy ogłoszeń (wyszukiwanie, filtrowanie, sortowanie)',
        description: 'Domyślnie zwraca nadchodzące wydarzenia od najbliższego terminu. Wszystkie parametry są opcjonalne i można je łączyć.',
        parameters: [
          { name: 'q', in: 'query', description: 'Szukana fraza w tytule lub nazwie miejsca', schema: { type: 'string', maxLength: 100 }, example: 'orlik' },
          { name: 'sport', in: 'query', description: 'Dyscyplina', schema: { type: 'string', enum: SPORTS } },
          { name: 'level', in: 'query', description: 'Poziom zaawansowania', schema: { type: 'string', enum: LEVELS } },
          { name: 'date_from', in: 'query', description: 'Wydarzenia od tej chwili (ISO)', schema: { type: 'string', format: 'date-time' }, example: '2026-11-20T00:00:00.000Z' },
          { name: 'date_to', in: 'query', description: 'Wydarzenia przed tą chwilą (ISO)', schema: { type: 'string', format: 'date-time' }, example: '2026-11-21T00:00:00.000Z' },
          { name: 'only_free', in: 'query', description: 'true = tylko wydarzenia z wolnymi miejscami', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'show_finished', in: 'query', description: 'true = pokaż także zakończone (domyślnie ukryte)', schema: { type: 'string', enum: ['true', 'false'] } },
          {
            name: 'sort', in: 'query',
            description: 'date – najbliższe (domyślnie), -date – najdalsze, -created – najnowsze ogłoszenia, title – alfabetycznie, free – najwięcej wolnych miejsc',
            schema: { type: 'string', enum: ['date', '-date', '-created', 'title', 'free'], default: 'date' }
          }
        ],
        responses: {
          200: {
            description: 'Lista ogłoszeń',
            content: {
              'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Event' } } }
            }
          },
          400: validationResponse({ message: 'Błąd walidacji', errors: ['Parametr sport musi być jednym z: Piłka nożna, Koszykówka, Siatkówka, Tenis, Piłka ręczna.'] }),
          500: serverError
        }
      },
      post: {
        tags: ['Wydarzenia'],
        summary: 'Dodanie nowego ogłoszenia (wymaga zalogowania)',
        description: 'Autor ogłoszenia jest automatycznie zapisywany jako pierwszy uczestnik.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/EventInput' } } }
        },
        responses: {
          201: {
            description: 'Ogłoszenie dodane',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Event' } } }
          },
          400: validationResponse({
            message: 'Błąd walidacji',
            errors: ['Data wydarzenia musi być w przyszłości.', `Limit graczy musi być liczbą całkowitą od ${MIN_PLAYERS} do ${MAX_PLAYERS}.`]
          }),
          401: unauthorized,
          500: serverError
        }
      }
    },

    '/api/events/{id}': {
      get: {
        tags: ['Wydarzenia'],
        summary: 'Szczegóły ogłoszenia wraz z listą uczestników',
        parameters: [eventIdParam],
        responses: {
          200: {
            description: 'Szczegóły ogłoszenia',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/EventDetails' } } }
          },
          404: notFound,
          500: serverError
        }
      },
      put: {
        tags: ['Wydarzenia'],
        summary: 'Edycja ogłoszenia (tylko autor)',
        description: 'Trzeba przesłać wszystkie pola. Limit graczy nie może być mniejszy niż liczba zapisanych osób. Zakończonego wydarzenia nie można edytować.',
        security: [{ bearerAuth: [] }],
        parameters: [eventIdParam],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/EventInput' } } }
        },
        responses: {
          200: {
            description: 'Ogłoszenie zaktualizowane',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Event' } } }
          },
          400: validationResponse({ message: 'Błąd walidacji', errors: ['Tytuł jest wymagany i musi mieć od 3 do 100 znaków.'] }),
          401: unauthorized,
          403: errorResponse('Użytkownik nie jest autorem', { message: 'Tylko autor może edytować ogłoszenie.' }),
          404: notFound,
          409: errorResponse('Limit mniejszy niż liczba zapisanych', { message: 'Limit graczy nie może być mniejszy niż liczba osób już zapisanych.' }),
          500: serverError
        }
      },
      delete: {
        tags: ['Wydarzenia'],
        summary: 'Usunięcie ogłoszenia (tylko autor)',
        security: [{ bearerAuth: [] }],
        parameters: [eventIdParam],
        responses: {
          200: errorResponse('Ogłoszenie usunięte', { message: 'Wydarzenie zostało usunięte.' }),
          401: unauthorized,
          403: errorResponse('Użytkownik nie jest autorem', { message: 'Tylko autor może usunąć ogłoszenie.' }),
          404: notFound,
          500: serverError
        }
      }
    },

    '/api/events/{id}/participants': {
      get: {
        tags: ['Udział w wydarzeniach'],
        summary: 'Lista zapisanych uczestników',
        parameters: [eventIdParam],
        responses: {
          200: {
            description: 'Lista uczestników',
            content: {
              'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Participant' } } }
            }
          },
          404: notFound,
          500: serverError
        }
      }
    },

    '/api/events/{id}/join': {
      post: {
        tags: ['Udział w wydarzeniach'],
        summary: 'Rezerwacja miejsca w meczu',
        security: [{ bearerAuth: [] }],
        parameters: [eventIdParam],
        responses: {
          201: {
            description: 'Dołączono do wydarzenia',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ParticipationResponse' } } }
          },
          400: errorResponse('Wydarzenie już się odbyło', { message: 'To wydarzenie już się odbyło.' }),
          401: unauthorized,
          404: notFound,
          409: errorResponse('Brak miejsc albo użytkownik jest już zapisany', { message: 'Brak wolnych miejsc.' }),
          500: serverError
        }
      }
    },

    '/api/events/{id}/leave': {
      delete: {
        tags: ['Udział w wydarzeniach'],
        summary: 'Rezygnacja z udziału',
        description: 'Organizator nie może zrezygnować ze swojego wydarzenia (może je usunąć).',
        security: [{ bearerAuth: [] }],
        parameters: [eventIdParam],
        responses: {
          200: {
            description: 'Zrezygnowano z udziału',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ParticipationResponse' } } }
          },
          400: errorResponse('Organizator albo wydarzenie zakończone', { message: 'Organizator nie może zrezygnować. Może usunąć ogłoszenie.' }),
          401: unauthorized,
          404: errorResponse('Wydarzenie nie istnieje albo użytkownik nie jest zapisany', { message: 'Nie jesteś zapisany na to wydarzenie.' }),
          500: serverError
        }
      }
    }
  },

  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
    },

    schemas: {
      Message: {
        type: 'object',
        properties: { message: { type: 'string' } }
      },
      ValidationError: {
        type: 'object',
        properties: {
          message: { type: 'string', example: 'Błąd walidacji' },
          errors: { type: 'array', items: { type: 'string' } }
        }
      },

      RegisterInput: {
        type: 'object',
        required: ['username', 'email', 'password'],
        properties: {
          username: { type: 'string', minLength: 3, maxLength: 30, example: 'jan_kowalski' },
          email: { type: 'string', format: 'email', maxLength: 100, example: 'jan@example.com' },
          password: {
            type: 'string', minLength: 8, maxLength: 72, example: 'haslo1234',
            description: 'Co najmniej jedna litera i jedna cyfra'
          }
        }
      },
      LoginInput: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'jan@example.com' },
          password: { type: 'string', example: 'haslo1234' }
        }
      },
      UserShort: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          username: { type: 'string', example: 'jan_kowalski' },
          email: { type: 'string', example: 'jan@example.com' }
        }
      },
      LoginResponse: {
        type: 'object',
        properties: {
          token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
          user: { $ref: '#/components/schemas/UserShort' }
        }
      },
      Me: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          username: { type: 'string', example: 'jan_kowalski' },
          email: { type: 'string', example: 'jan@example.com' },
          created_at: { type: 'string', example: '2026-11-15 10:00:00' },
          organized_events: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
          joined_events: { type: 'array', items: { $ref: '#/components/schemas/Event' } }
        }
      },

      EventInput: {
        type: 'object',
        required: ['title', 'sport_type', 'date_time', 'location_name', 'latitude', 'longitude', 'max_players', 'skill_level'],
        properties: {
          title: { type: 'string', minLength: 3, maxLength: 100, example: 'Wieczorna piłka na Orliku' },
          sport_type: { type: 'string', enum: SPORTS, example: 'Piłka nożna' },
          date_time: {
            type: 'string', format: 'date-time', example: '2027-06-15T18:00:00.000Z',
            description: 'Musi być w przyszłości'
          },
          location_name: { type: 'string', minLength: 3, maxLength: 150, example: 'Orlik, ul. Wiejska 45A' },
          latitude: { type: 'number', minimum: AREA.minLat, maximum: AREA.maxLat, example: 53.117 },
          longitude: { type: 'number', minimum: AREA.minLng, maximum: AREA.maxLng, example: 23.146 },
          max_players: { type: 'integer', minimum: MIN_PLAYERS, maximum: MAX_PLAYERS, example: 10 },
          skill_level: { type: 'string', enum: LEVELS, example: 'Dowolny' },
          description: { type: 'string', maxLength: 1000, example: 'Gramy 5 na 5, piłka będzie.' }
        }
      },
      Event: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          title: { type: 'string', example: 'Wieczorna piłka na Orliku' },
          sport_type: { type: 'string', enum: SPORTS },
          date_time: { type: 'string', format: 'date-time', example: '2027-06-15T18:00:00.000Z' },
          location_name: { type: 'string', example: 'Orlik, ul. Wiejska 45A' },
          latitude: { type: 'number', example: 53.117 },
          longitude: { type: 'number', example: 23.146 },
          max_players: { type: 'integer', example: 10 },
          skill_level: { type: 'string', enum: LEVELS },
          description: { type: 'string', example: 'Gramy 5 na 5, piłka będzie.' },
          author_id: { type: 'integer', example: 1 },
          author_name: { type: 'string', example: 'jan_kowalski' },
          players: { type: 'integer', description: 'Liczba zapisanych osób', example: 1 },
          free_slots: { type: 'integer', description: 'Wolne miejsca', example: 9 },
          status: { type: 'string', enum: ['Planowane', 'Brak miejsc', 'Zakończone'], example: 'Planowane' }
        }
      },
      Participant: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 2 },
          username: { type: 'string', example: 'ania' },
          joined_at: { type: 'string', example: '2026-11-15 10:05:00' }
        }
      },
      EventDetails: {
        allOf: [
          { $ref: '#/components/schemas/Event' },
          {
            type: 'object',
            properties: {
              participants: { type: 'array', items: { $ref: '#/components/schemas/Participant' } }
            }
          }
        ]
      },
      ParticipationResponse: {
        type: 'object',
        properties: {
          message: { type: 'string', example: 'Dołączono do wydarzenia.' },
          event: { $ref: '#/components/schemas/Event' }
        }
      }
    }
  }
};
