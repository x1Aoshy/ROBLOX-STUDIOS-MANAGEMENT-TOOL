import Link from 'next/link'
// Contornos vectoriales del archivo del estudio, con una versión en tinta blanca para el fondo rojo.
export function Brand({ inverse = false, className = '' }: { inverse?: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="80 60 1005 765" className={className} fill="none">
      <path fill="#fffcf6" d="M305 279 1079 64 910 216 945 148Z" />
      <path
        fill={inverse ? '#98101b' : '#82000c'}
        d="m225 739 247 67 52-127zm270 78 434-97 47-92zM317 422l340-43 59-84-363 75z"
      />
      <path
        fill={inverse ? '#fffdf6' : '#ff0913'}
        fillRule="evenodd"
        d="M85 569 279 303 900 189 717 517 732 492 866 454 901 382 785 400 842 309 958 287 1026 364 976 466 930 499 1008 568 976 628 495 817 589 575 729 294 353 371 242 536 301 618 454 607 487 530 330 547 389 457 634 429 524 679 225 739ZM646 659 821 622 853 546 691 568Z"
      />
    </svg>
  )
}
export function BrandLink({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link href="/" className="brand-link" aria-label="Go Big Studios home">
      <Brand inverse={inverse} />
    </Link>
  )
}
