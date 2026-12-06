<script setup>
defineProps({
  participants: { type: Array, default: () => [] },
  authorId: { type: Number, required: true }
})
</script>

<template>
  <ul class="participants">
    <li v-for="(person, index) in participants" :key="person.id" :class="{ author: person.id === authorId }">
      {{ index + 1 }}. {{ person.username }}
      <span v-if="person.id === authorId">(organizator)</span>
    </li>
  </ul>
</template>
