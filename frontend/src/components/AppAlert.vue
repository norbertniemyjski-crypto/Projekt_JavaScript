<script setup>
// Ramka z komunikatem; treść przekazujemy przez slot
defineProps({
  type: {
    type: String,
    default: 'info',
    validator: (value) => ['info', 'error', 'success'].includes(value)
  }
})
</script>

<template>
  <div class="alert" :class="`alert-${type}`">
    <slot></slot>
  </div>
</template>
