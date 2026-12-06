import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'

import HomeView from '../views/HomeView.vue'
import EventDetailsView from '../views/EventDetailsView.vue'
import EventFormView from '../views/EventFormView.vue'
import LoginView from '../views/LoginView.vue'
import RegisterView from '../views/RegisterView.vue'
import ProfileView from '../views/ProfileView.vue'
import NotFoundView from '../views/NotFoundView.vue'

const routes = [
  { path: '/', name: 'home', component: HomeView },
  { path: '/events/new', name: 'eventCreate', component: EventFormView, meta: { requiresAuth: true } },
  { path: '/events/:id', name: 'eventDetails', component: EventDetailsView },
  { path: '/events/:id/edit', name: 'eventEdit', component: EventFormView, meta: { requiresAuth: true } },
  { path: '/login', name: 'login', component: LoginView },
  { path: '/register', name: 'register', component: RegisterView },
  { path: '/profile', name: 'profile', component: ProfileView, meta: { requiresAuth: true } },
  { path: '/:pathMatch(.*)*', name: 'notFound', component: NotFoundView }
]

export const router = createRouter({
  history: createWebHistory(),
  routes
})

// Navigation guard - widoki z meta.requiresAuth tylko dla zalogowanych
router.beforeEach((to) => {
  const { isLoggedIn } = useAuth()
  if (to.meta.requiresAuth && !isLoggedIn.value) {
    // po zalogowaniu wrócimy na stronę, na którą użytkownik chciał wejść
    return { name: 'login', query: { redirect: to.fullPath } }
  }
})
