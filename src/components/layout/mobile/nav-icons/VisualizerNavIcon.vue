<template>
  <NavIcon :plays="props.plays">
    <path
      class="wave wave-1"
      d="M4 10v4"
    />
    <path
      class="wave wave-2"
      d="M8 7v10"
    />
    <path
      class="wave wave-3"
      d="M12 4v16"
    />
    <path
      class="wave wave-4"
      d="M16 7v10"
    />
    <path
      class="wave wave-5"
      d="M20 10v4"
    />
  </NavIcon>
</template>

<script setup lang="ts">
import NavIcon, { type NavIconProps } from "./NavIcon.vue";

const props = defineProps<NavIconProps>();
</script>

<style scoped>
.wave {
  transform-box: fill-box;
  transform-origin: center;
}

.wave-1 {
  --wave-delay: 0ms;
}

.wave-2 {
  --wave-delay: 55ms;
}

.wave-3 {
  --wave-delay: 110ms;
}

.wave-4 {
  --wave-delay: 165ms;
}

.wave-5 {
  --wave-delay: 220ms;
}

[data-playing] .wave {
  animation: wave-bounce 520ms var(--wave-delay, 0ms) cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes wave-bounce {
  0% {
    transform: scaleY(1);
  }
  35% {
    transform: scaleY(0.45);
  }
  70% {
    transform: scaleY(1.22);
  }
  100% {
    transform: scaleY(1);
  }
}
</style>
