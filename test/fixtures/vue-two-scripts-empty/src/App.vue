<script lang="ts">
export const foo = 1
</script>

<script setup lang="ts">
// glob-guard:required
const pages = import.meta.glob('./pages/*.ts')
</script>

<template>
  <div />
</template>
